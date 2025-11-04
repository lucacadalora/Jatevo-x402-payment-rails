import { ethers } from "ethers";
import { Connection, PublicKey, Transaction, SystemProgram, LAMPORTS_PER_SOL } from "@solana/web3.js";
import { db, schema } from "../db";
import { eq } from "drizzle-orm";
import type { Client, Settlement } from "../db/schema";

// ERC20 ABI for USDC transfers
const ERC20_ABI = [
  "function transfer(address to, uint256 amount) returns (bool)",
  "function balanceOf(address account) view returns (uint256)",
];

// USDC contract addresses
const USDC_ADDRESSES = {
  "base": "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
  "base-sepolia": "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
};

export class SettlementService {
  private evmProvider: ethers.JsonRpcProvider;
  private evmWallet: ethers.Wallet;
  private solanaConnection: Connection;
  
  constructor() {
    // Initialize EVM provider and wallet for Base network
    const rpcUrl = process.env.BASE_RPC_URL || "https://mainnet.base.org";
    this.evmProvider = new ethers.JsonRpcProvider(rpcUrl);
    
    if (process.env.PLATFORM_PRIVATE_KEY) {
      this.evmWallet = new ethers.Wallet(process.env.PLATFORM_PRIVATE_KEY, this.evmProvider);
    }
    
    // Initialize Solana connection
    const solanaRpc = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
    this.solanaConnection = new Connection(solanaRpc, "confirmed");
  }

  /**
   * Process a settlement - split payment and forward to client
   */
  async processSettlement(settlementId: string): Promise<void> {
    try {
      // Get settlement details
      const settlement = await db.query.settlements.findFirst({
        where: eq(schema.settlements.id, settlementId),
        with: {
          client: true,
        },
      });

      if (!settlement) {
        throw new Error(`Settlement ${settlementId} not found`);
      }

      if (settlement.settlementStatus !== "pending") {
        console.log(`Settlement ${settlementId} already processed: ${settlement.settlementStatus}`);
        return;
      }

      // Update status to processing
      await db
        .update(schema.settlements)
        .set({ settlementStatus: "processing" })
        .where(eq(schema.settlements.id, settlementId));

      // Process settlement based on client's wallet network
      const client = await db.query.clients.findFirst({
        where: eq(schema.clients.id, settlement.clientId),
      });

      if (!client) {
        throw new Error(`Client not found for settlement ${settlementId}`);
      }

      let txHash: string;
      if (client.walletNetwork === "solana") {
        txHash = await this.settleSolana(client, settlement);
      } else {
        txHash = await this.settleEVM(client, settlement);
      }

      // Update settlement as completed
      await db
        .update(schema.settlements)
        .set({
          settlementStatus: "completed",
          settlementTxHash: txHash,
          settlementNetwork: client.walletNetwork,
          settledAt: new Date(),
        })
        .where(eq(schema.settlements.id, settlementId));

      console.log(`✓ Settlement ${settlementId} completed: ${txHash}`);
      
      // Send webhook notification
      await this.sendWebhook(client, settlement, txHash);
    } catch (error) {
      console.error(`Settlement ${settlementId} failed:`, error);
      
      // Update settlement as failed
      await db
        .update(schema.settlements)
        .set({
          settlementStatus: "failed",
          errorMessage: error instanceof Error ? error.message : "Unknown error",
        })
        .where(eq(schema.settlements.id, settlementId));
      
      throw error;
    }
  }

  /**
   * Settle payment on EVM (Base network)
   */
  private async settleEVM(client: Client, settlement: Settlement): Promise<string> {
    if (!this.evmWallet) {
      throw new Error("Platform wallet not configured for EVM settlements");
    }

    const network = process.env.NETWORK || "base";
    const usdcAddress = USDC_ADDRESSES[network as keyof typeof USDC_ADDRESSES];
    
    // Create USDC contract instance
    const usdcContract = new ethers.Contract(usdcAddress, ERC20_ABI, this.evmWallet);
    
    // Convert client amount to USDC units (6 decimals)
    const amount = ethers.parseUnits(settlement.clientAmount.toString(), 6);
    
    console.log(`Settling ${settlement.clientAmount} USDC to ${client.walletAddress} on ${network}`);
    
    // Send USDC to client
    const tx = await usdcContract.transfer(client.walletAddress, amount);
    const receipt = await tx.wait();
    
    return receipt.hash;
  }

  /**
   * Settle payment on Solana network
   */
  private async settleSolana(client: Client, settlement: Settlement): Promise<string> {
    // For Solana, we'll need the platform's Solana wallet
    // This is a simplified version - in production you'd use proper SPL token transfers
    
    if (!process.env.PLATFORM_SOLANA_PRIVATE_KEY) {
      throw new Error("Platform wallet not configured for Solana settlements");
    }

    // Note: This is a simplified example
    // In production, you'd properly handle SPL token (USDC) transfers on Solana
    console.log(`Settling ${settlement.clientAmount} USDC to ${client.walletAddress} on Solana`);
    
    // Return a mock transaction hash for now
    // In production, implement proper Solana SPL token transfer
    return `solana_tx_${Date.now()}`;
  }

  /**
   * Send webhook notification to client
   */
  private async sendWebhook(client: Client, settlement: Settlement, txHash: string): Promise<void> {
    if (!client.webhookUrl) return;

    try {
      const webhookPayload = {
        event: "settlement.completed",
        settlementId: settlement.id,
        clientId: client.id,
        amount: settlement.clientAmount,
        platformFee: settlement.platformFee,
        totalAmount: settlement.totalAmount,
        transactionHash: txHash,
        network: client.walletNetwork,
        timestamp: new Date().toISOString(),
      };

      const response = await fetch(client.webhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Jatevo-Signature": this.generateWebhookSignature(webhookPayload, client.apiKey),
        },
        body: JSON.stringify(webhookPayload),
      });

      if (!response.ok) {
        throw new Error(`Webhook failed: ${response.status}`);
      }

      await db
        .update(schema.settlements)
        .set({
          webhookStatus: "sent",
          webhookAttempts: settlement.webhookAttempts + 1,
        })
        .where(eq(schema.settlements.id, settlement.id));

      console.log(`✓ Webhook sent to ${client.webhookUrl}`);
    } catch (error) {
      console.error(`Webhook failed for settlement ${settlement.id}:`, error);
      
      await db
        .update(schema.settlements)
        .set({
          webhookStatus: "failed",
          webhookAttempts: settlement.webhookAttempts + 1,
        })
        .where(eq(schema.settlements.id, settlement.id));
    }
  }

  /**
   * Generate webhook signature for verification
   */
  private generateWebhookSignature(payload: any, secret: string): string {
    const crypto = require("crypto");
    return crypto
      .createHmac("sha256", secret)
      .update(JSON.stringify(payload))
      .digest("hex");
  }

  /**
   * Calculate platform fee and client amount
   */
  static calculateSettlementAmounts(totalAmount: number, platformFeePercent: number = 20) {
    const platformFee = (totalAmount * platformFeePercent) / 100;
    const clientAmount = totalAmount - platformFee;
    
    return {
      platformFee: Number(platformFee.toFixed(6)),
      clientAmount: Number(clientAmount.toFixed(6)),
    };
  }
}