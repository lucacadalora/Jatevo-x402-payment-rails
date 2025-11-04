import { Request, Response, NextFunction } from "express";
import { db, schema } from "../db";
import { eq } from "drizzle-orm";
import { SettlementService } from "../services/settlement.service";
import { X402PaymentVerifier } from "./x402-verifier";

interface X402Payment {
  from: string;
  to: string;
  amount: string;
  signature: string;
  network: string;
  transactionHash?: string;
  timestamp: string;
}

// Initialize payment verifier
const paymentVerifier = new X402PaymentVerifier();

/**
 * Middleware to verify x402 payment and handle settlement
 */
export async function x402PaymentMiddleware(
  req: Request & { client?: any; payment?: X402Payment },
  res: Response,
  next: NextFunction
) {
  try {
    const paymentHeader = req.headers["x-payment"] as string;
    
    if (!paymentHeader) {
      // Return 402 Payment Required with payment instructions
      const client = req.client;
      if (!client) {
        return res.status(400).json({ error: "Client not found" });
      }
      
      const paymentRequirements = {
        x402Version: 1,
        error: "Payment required",
        accepts: [
          {
            scheme: "exact",
            network: client.walletNetwork,
            maxAmountRequired: (parseFloat(client.pricing) * 1_000_000).toString(), // Convert to USDC units
            resource: `${process.env.BASE_URL || "http://localhost:3000"}${req.path}`,
            description: `Payment for ${client.name} API`,
            payTo: process.env.PLATFORM_WALLET_ADDRESS,
            maxTimeoutSeconds: 60,
            asset: client.walletNetwork === "base" 
              ? "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" // USDC on Base
              : "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC on Solana
          },
        ],
      };
      
      return res.status(402).json(paymentRequirements);
    }
    
    // Verify payment on-chain
    const client = req.client;
    const expectedAmount = client.pricing;
    
    console.log(`[X402 Middleware] Verifying payment for ${client.name}`);
    const verificationResult = await paymentVerifier.verifyPayment(paymentHeader, expectedAmount);
    
    if (!verificationResult.valid) {
      console.log(`[X402 Middleware] Payment verification failed: ${verificationResult.error}`);
      return res.status(402).json({ 
        error: "Payment verification failed",
        details: verificationResult.error,
        message: "Please ensure your payment was successfully processed on-chain"
      });
    }
    
    console.log(`[X402 Middleware] ✓ Payment verified from ${verificationResult.from}`);
    
    // Extract verified payment data
    const paymentData: X402Payment = {
      from: verificationResult.from!,
      to: verificationResult.to!,
      amount: verificationResult.amount!,
      signature: "",
      network: verificationResult.network!,
      transactionHash: verificationResult.transactionHash,
      timestamp: new Date().toISOString(),
    };
    
    // Verify payment amount matches client pricing
    const receivedAmount = parseFloat(paymentData.amount) / 1_000_000; // Convert from USDC units
    const expectedAmountNum = parseFloat(expectedAmount);
    
    if (receivedAmount < expectedAmountNum) {
      return res.status(402).json({ 
        error: "Insufficient payment",
        expected: expectedAmountNum,
        received: receivedAmount,
      });
    }
    
    // Create settlement record with verified on-chain data
    const { platformFee, clientAmount } = SettlementService.calculateSettlementAmounts(
      receivedAmount,
      client.platformFeePercent
    );
    
    const [settlement] = await db
      .insert(schema.settlements)
      .values({
        clientId: client.id,
        transactionHash: paymentData.transactionHash || `verified_${Date.now()}`,
        paymentNetwork: paymentData.network,
        payerAddress: paymentData.from,
        totalAmount: receivedAmount.toString(),
        platformFee: platformFee.toString(),
        clientAmount: clientAmount.toString(),
        settlementStatus: "pending",
        requestEndpoint: req.path,
        requestMethod: req.method,
        requestBody: req.body,
      })
      .returning();
    
    console.log(`[X402 Middleware] Created settlement ${settlement.id} for ${receivedAmount} USDC`);
    
    // Attach payment and settlement info to request
    req.payment = paymentData;
    req.settlementId = settlement.id;
    
    // Process settlement asynchronously
    processSettlementAsync(settlement.id);
    
    next();
  } catch (error) {
    console.error("X402 middleware error:", error);
    res.status(500).json({ error: "Payment processing failed" });
  }
}

/**
 * Process settlement asynchronously
 */
async function processSettlementAsync(settlementId: string) {
  try {
    const settlementService = new SettlementService();
    await settlementService.processSettlement(settlementId);
  } catch (error) {
    console.error(`Failed to process settlement ${settlementId}:`, error);
  }
}

/**
 * Middleware to authenticate client by API key
 */
export async function authenticateClient(
  req: Request & { client?: any },
  res: Response,
  next: NextFunction
) {
  try {
    const apiKey = req.headers["x-api-key"] as string;
    const clientId = req.params.clientId;
    
    if (!apiKey && !clientId) {
      return res.status(401).json({ error: "API key or client ID required" });
    }
    
    let client;
    
    if (apiKey) {
      // Find client by API key
      client = await db.query.clients.findFirst({
        where: eq(schema.clients.apiKey, apiKey),
      });
    } else if (clientId) {
      // Find client by ID
      client = await db.query.clients.findFirst({
        where: eq(schema.clients.id, clientId),
      });
    }
    
    if (!client) {
      return res.status(401).json({ error: "Invalid API key or client ID" });
    }
    
    if (!client.isActive) {
      return res.status(403).json({ error: "Client account is inactive" });
    }
    
    req.client = client;
    next();
  } catch (error) {
    console.error("Client authentication error:", error);
    res.status(500).json({ error: "Authentication failed" });
  }
}

// Extend Express Request type
declare global {
  namespace Express {
    interface Request {
      client?: any;
      payment?: X402Payment;
      settlementId?: string;
    }
  }
}