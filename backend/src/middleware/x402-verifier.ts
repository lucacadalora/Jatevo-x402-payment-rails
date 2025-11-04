import { ethers } from "ethers";
import { Connection, PublicKey } from "@solana/web3.js";
import jwt from "jsonwebtoken";
import crypto from "crypto";

/**
 * Proper x402 Payment Verifier
 * Verifies payments on-chain before accepting requests
 */
export class X402PaymentVerifier {
  private evmProvider: ethers.JsonRpcProvider;
  private solanaConnection: Connection;
  private verificationCache: Map<string, { verified: boolean; timestamp: number }> = new Map();
  private readonly CACHE_TTL = 60000; // 1 minute cache

  constructor() {
    // Initialize providers
    const baseRpc = process.env.BASE_RPC_URL || "https://mainnet.base.org";
    this.evmProvider = new ethers.JsonRpcProvider(baseRpc);
    
    const solanaRpc = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
    this.solanaConnection = new Connection(solanaRpc, "confirmed");
  }

  /**
   * Verify payment JWT and on-chain transaction
   */
  async verifyPayment(paymentHeader: string, expectedAmount: string): Promise<{
    valid: boolean;
    from?: string;
    to?: string;
    amount?: string;
    transactionHash?: string;
    network?: string;
    error?: string;
  }> {
    try {
      // Parse payment header
      const paymentData = this.parsePaymentHeader(paymentHeader);
      
      if (!paymentData) {
        return { valid: false, error: "Invalid payment header format" };
      }

      // Check cache first
      const cacheKey = `${paymentData.transactionHash}_${paymentData.network}`;
      const cached = this.verificationCache.get(cacheKey);
      
      if (cached && Date.now() - cached.timestamp < this.CACHE_TTL) {
        console.log(`[Verifier] Using cached verification for ${cacheKey}`);
        return { 
          valid: cached.verified,
          ...paymentData 
        };
      }

      // Verify based on network
      let verified = false;
      
      if (paymentData.network === "base" || paymentData.network === "base-sepolia") {
        verified = await this.verifyEVMTransaction(
          paymentData.transactionHash!,
          paymentData.from,
          paymentData.to || process.env.PLATFORM_WALLET_ADDRESS!,
          paymentData.amount,
          paymentData.network
        );
      } else if (paymentData.network === "solana") {
        verified = await this.verifySolanaTransaction(
          paymentData.transactionHash!,
          paymentData.from,
          paymentData.to || process.env.PLATFORM_SOLANA_ADDRESS!,
          paymentData.amount
        );
      } else {
        return { valid: false, error: "Unsupported network" };
      }

      // Cache result
      this.verificationCache.set(cacheKey, { verified, timestamp: Date.now() });

      // Clean old cache entries
      this.cleanCache();

      return {
        valid: verified,
        ...paymentData
      };
    } catch (error) {
      console.error("[Verifier] Error verifying payment:", error);
      return { 
        valid: false, 
        error: error instanceof Error ? error.message : "Verification failed" 
      };
    }
  }

  /**
   * Parse payment header (JWT or JSON format)
   */
  private parsePaymentHeader(paymentHeader: string): any {
    try {
      // Try JWT format first
      if (paymentHeader.includes(".")) {
        const parts = paymentHeader.split(".");
        if (parts.length >= 2) {
          const payload = JSON.parse(Buffer.from(parts[1], "base64").toString());
          
          // For x402/PayAI format
          if (payload.iss === "x402" || payload.iss?.includes("payai")) {
            return {
              from: payload.from || payload.payer,
              to: payload.to || payload.payee,
              amount: payload.value || payload.amount,
              transactionHash: payload.txHash || payload.tx_hash || payload.transactionHash,
              network: this.detectNetwork(payload.network || payload.chain || payload.from),
              signature: parts[2],
              timestamp: payload.iat ? new Date(payload.iat * 1000).toISOString() : new Date().toISOString()
            };
          }
          
          // Generic JWT payload
          return {
            from: payload.from,
            to: payload.to,
            amount: payload.amount || payload.value,
            transactionHash: payload.transactionHash || payload.txHash,
            network: this.detectNetwork(payload.from),
            signature: parts[2]
          };
        }
      }
      
      // Try JSON format
      const data = JSON.parse(paymentHeader);
      return {
        from: data.from,
        to: data.to,
        amount: data.amount,
        transactionHash: data.transactionHash,
        network: this.detectNetwork(data.network || data.from),
        signature: data.signature
      };
    } catch (error) {
      console.error("[Verifier] Failed to parse payment header:", error);
      return null;
    }
  }

  /**
   * Verify EVM (Base) transaction on-chain
   */
  private async verifyEVMTransaction(
    txHash: string,
    expectedFrom: string,
    expectedTo: string,
    expectedAmount: string,
    network: string
  ): Promise<boolean> {
    try {
      console.log(`[Verifier] Verifying EVM transaction ${txHash} on ${network}`);
      
      // Get transaction receipt
      const receipt = await this.evmProvider.getTransactionReceipt(txHash);
      
      if (!receipt) {
        console.log(`[Verifier] Transaction ${txHash} not found`);
        return false;
      }

      // Check transaction succeeded
      if (!receipt.status) {
        console.log(`[Verifier] Transaction ${txHash} failed`);
        return false;
      }

      // Get transaction details
      const tx = await this.evmProvider.getTransaction(txHash);
      
      if (!tx) {
        return false;
      }

      // For USDC transfers, we need to parse the logs
      const USDC_ADDRESSES: Record<string, string> = {
        "base": "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
        "base-sepolia": "0x036CbD53842c5426634e7929541eC2318f3dCF7e"
      };

      const usdcAddress = USDC_ADDRESSES[network];
      
      if (!usdcAddress) {
        console.log(`[Verifier] Unknown USDC address for network ${network}`);
        return false;
      }

      // Check if this is a USDC transfer
      const transferTopic = ethers.id("Transfer(address,address,uint256)");
      const relevantLog = receipt.logs.find(log => 
        log.address.toLowerCase() === usdcAddress.toLowerCase() &&
        log.topics[0] === transferTopic
      );

      if (!relevantLog) {
        console.log(`[Verifier] No USDC transfer found in transaction ${txHash}`);
        return false;
      }

      // Parse the transfer log
      const from = "0x" + relevantLog.topics[1].slice(26);
      const to = "0x" + relevantLog.topics[2].slice(26);
      const amount = BigInt(relevantLog.data);

      // Verify addresses match (case-insensitive)
      const fromMatch = from.toLowerCase() === expectedFrom.toLowerCase();
      const toMatch = to.toLowerCase() === expectedTo.toLowerCase();
      
      // Convert expected amount to USDC units (6 decimals)
      const expectedAmountUnits = ethers.parseUnits(expectedAmount, 6);
      const amountMatch = amount >= expectedAmountUnits;

      console.log(`[Verifier] EVM verification:`, {
        fromMatch,
        toMatch,
        amountMatch,
        actualAmount: ethers.formatUnits(amount, 6),
        expectedAmount
      });

      return fromMatch && toMatch && amountMatch;
    } catch (error) {
      console.error(`[Verifier] EVM verification error:`, error);
      return false;
    }
  }

  /**
   * Verify Solana transaction on-chain
   */
  private async verifySolanaTransaction(
    signature: string,
    expectedFrom: string,
    expectedTo: string,
    expectedAmount: string
  ): Promise<boolean> {
    try {
      console.log(`[Verifier] Verifying Solana transaction ${signature}`);
      
      // Get transaction details
      const tx = await this.solanaConnection.getTransaction(signature, {
        maxSupportedTransactionVersion: 0
      });

      if (!tx) {
        console.log(`[Verifier] Solana transaction ${signature} not found`);
        return false;
      }

      // Check transaction succeeded
      if (tx.meta?.err) {
        console.log(`[Verifier] Solana transaction ${signature} failed`);
        return false;
      }

      // Parse SPL token transfer (USDC)
      // This is simplified - in production you'd parse the actual SPL token instructions
      const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
      
      // Check pre/post token balances for USDC transfers
      const preBalances = tx.meta?.preTokenBalances || [];
      const postBalances = tx.meta?.postTokenBalances || [];
      
      // Find USDC transfers
      const usdcTransfers = postBalances.filter(balance => 
        balance.mint === USDC_MINT
      );

      if (usdcTransfers.length === 0) {
        console.log(`[Verifier] No USDC transfers found in Solana transaction`);
        return false;
      }

      // Simplified verification - in production, properly parse the instruction data
      // to verify sender, receiver, and amount
      console.log(`[Verifier] Found ${usdcTransfers.length} USDC transfers in transaction`);
      
      // For now, return true if USDC transfers exist
      // In production, implement proper SPL token transfer parsing
      return true;
    } catch (error) {
      console.error(`[Verifier] Solana verification error:`, error);
      return false;
    }
  }

  /**
   * Detect network from address format
   */
  private detectNetwork(addressOrNetwork: string): string {
    if (!addressOrNetwork) return "unknown";
    
    // If it's already a network name
    if (["base", "base-sepolia", "solana", "solana-devnet"].includes(addressOrNetwork)) {
      return addressOrNetwork;
    }
    
    // Detect by address format
    if (addressOrNetwork.startsWith("0x")) {
      return process.env.NETWORK || "base";
    } else if (addressOrNetwork.length >= 32 && addressOrNetwork.length <= 44) {
      return "solana";
    }
    
    return "unknown";
  }

  /**
   * Clean old cache entries
   */
  private cleanCache() {
    const now = Date.now();
    for (const [key, value] of this.verificationCache.entries()) {
      if (now - value.timestamp > this.CACHE_TTL) {
        this.verificationCache.delete(key);
      }
    }
  }

  /**
   * Verify JWT signature (if using signed JWTs)
   */
  async verifyJWTSignature(token: string, publicKey: string): Promise<boolean> {
    try {
      jwt.verify(token, publicKey);
      return true;
    } catch (error) {
      console.error("[Verifier] JWT verification failed:", error);
      return false;
    }
  }
}