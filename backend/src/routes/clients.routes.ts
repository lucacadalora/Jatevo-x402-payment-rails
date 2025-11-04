import { Router, Request, Response } from "express";
import { db, schema } from "../db";
import { eq, desc } from "drizzle-orm";
import { insertClientSchema, updateClientSchema } from "../db/schema";
import { z } from "zod";
import { v4 as uuidv4 } from "uuid";
import crypto from "crypto";

const router = Router();

/**
 * Register a new client
 * POST /api/clients/register
 */
router.post("/register", async (req: Request, res: Response) => {
  try {
    // Validate request body
    const validatedData = insertClientSchema.parse(req.body);
    
    // Generate unique API key for the client
    const apiKey = generateApiKey();
    
    // Create client record
    const [client] = await db
      .insert(schema.clients)
      .values({
        ...validatedData,
        apiKey,
        platformFeePercent: validatedData.platformFeePercent || 20, // Default 20% platform fee
      })
      .returning();
    
    // Return client details with API key (only shown once)
    res.status(201).json({
      message: "Client registered successfully",
      client: {
        id: client.id,
        name: client.name,
        email: client.email,
        apiKey: client.apiKey, // Only returned on registration
        apiEndpoint: client.apiEndpoint,
        serviceType: client.serviceType,
        pricing: client.pricing,
        platformFeePercent: client.platformFeePercent,
        walletAddress: client.walletAddress,
        walletNetwork: client.walletNetwork,
        webhookUrl: client.webhookUrl,
        wrapperEndpoint: `/api/wrapper/${client.id}/*`, // The endpoint clients will use
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        error: "Validation error",
        details: error.errors,
      });
    }
    
    console.error("Client registration error:", error);
    res.status(500).json({ error: "Failed to register client" });
  }
});

/**
 * Update client details
 * PATCH /api/clients/:clientId
 */
router.patch("/:clientId", async (req: Request, res: Response) => {
  try {
    const { clientId } = req.params;
    const apiKey = req.headers["x-api-key"] as string;
    
    // Verify ownership
    const client = await db.query.clients.findFirst({
      where: eq(schema.clients.id, clientId),
    });
    
    if (!client) {
      return res.status(404).json({ error: "Client not found" });
    }
    
    if (client.apiKey !== apiKey) {
      return res.status(403).json({ error: "Unauthorized" });
    }
    
    // Validate update data
    const validatedData = updateClientSchema.parse(req.body);
    
    // Update client
    const [updatedClient] = await db
      .update(schema.clients)
      .set({
        ...validatedData,
        updatedAt: new Date(),
      })
      .where(eq(schema.clients.id, clientId))
      .returning();
    
    res.json({
      message: "Client updated successfully",
      client: {
        ...updatedClient,
        apiKey: undefined, // Don't return API key in updates
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        error: "Validation error",
        details: error.errors,
      });
    }
    
    console.error("Client update error:", error);
    res.status(500).json({ error: "Failed to update client" });
  }
});

/**
 * Get client details
 * GET /api/clients/:clientId
 */
router.get("/:clientId", async (req: Request, res: Response) => {
  try {
    const { clientId } = req.params;
    const apiKey = req.headers["x-api-key"] as string;
    
    const client = await db.query.clients.findFirst({
      where: eq(schema.clients.id, clientId),
    });
    
    if (!client) {
      return res.status(404).json({ error: "Client not found" });
    }
    
    // Only show full details if authenticated
    if (client.apiKey === apiKey) {
      res.json({
        ...client,
        apiKey: undefined, // Don't return API key
      });
    } else {
      // Public information only
      res.json({
        id: client.id,
        name: client.name,
        description: client.description,
        serviceType: client.serviceType,
        pricing: client.pricing,
        wrapperEndpoint: `/api/wrapper/${client.id}/*`,
      });
    }
  } catch (error) {
    console.error("Client fetch error:", error);
    res.status(500).json({ error: "Failed to fetch client" });
  }
});

/**
 * List all active clients (public)
 * GET /api/clients
 */
router.get("/", async (req: Request, res: Response) => {
  try {
    const clients = await db.query.clients.findMany({
      where: eq(schema.clients.isActive, true),
      orderBy: [desc(schema.clients.createdAt)],
    });
    
    // Return public information only
    const publicClients = clients.map(client => ({
      id: client.id,
      name: client.name,
      description: client.description,
      serviceType: client.serviceType,
      pricing: client.pricing,
      wrapperEndpoint: `/api/wrapper/${client.id}/*`,
    }));
    
    res.json(publicClients);
  } catch (error) {
    console.error("Client list error:", error);
    res.status(500).json({ error: "Failed to list clients" });
  }
});

/**
 * Get client statistics
 * GET /api/clients/:clientId/stats
 */
router.get("/:clientId/stats", async (req: Request, res: Response) => {
  try {
    const { clientId } = req.params;
    const apiKey = req.headers["x-api-key"] as string;
    
    // Verify ownership
    const client = await db.query.clients.findFirst({
      where: eq(schema.clients.id, clientId),
    });
    
    if (!client) {
      return res.status(404).json({ error: "Client not found" });
    }
    
    if (client.apiKey !== apiKey) {
      return res.status(403).json({ error: "Unauthorized" });
    }
    
    // Get settlement statistics
    const settlements = await db.query.settlements.findMany({
      where: eq(schema.settlements.clientId, clientId),
    });
    
    const stats = {
      totalTransactions: settlements.length,
      totalVolume: settlements.reduce((sum, s) => sum + parseFloat(s.totalAmount), 0),
      totalEarnings: settlements.reduce((sum, s) => sum + parseFloat(s.clientAmount), 0),
      totalPlatformFees: settlements.reduce((sum, s) => sum + parseFloat(s.platformFee), 0),
      pendingSettlements: settlements.filter(s => s.settlementStatus === "pending").length,
      completedSettlements: settlements.filter(s => s.settlementStatus === "completed").length,
      failedSettlements: settlements.filter(s => s.settlementStatus === "failed").length,
    };
    
    res.json(stats);
  } catch (error) {
    console.error("Client stats error:", error);
    res.status(500).json({ error: "Failed to fetch client statistics" });
  }
});

/**
 * Get client settlements
 * GET /api/clients/:clientId/settlements
 */
router.get("/:clientId/settlements", async (req: Request, res: Response) => {
  try {
    const { clientId } = req.params;
    const apiKey = req.headers["x-api-key"] as string;
    
    // Verify ownership
    const client = await db.query.clients.findFirst({
      where: eq(schema.clients.id, clientId),
    });
    
    if (!client) {
      return res.status(404).json({ error: "Client not found" });
    }
    
    if (client.apiKey !== apiKey) {
      return res.status(403).json({ error: "Unauthorized" });
    }
    
    // Get settlements with pagination
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 50;
    const offset = (page - 1) * limit;
    
    const settlements = await db.query.settlements.findMany({
      where: eq(schema.settlements.clientId, clientId),
      orderBy: [desc(schema.settlements.createdAt)],
      limit,
      offset,
    });
    
    res.json({
      settlements,
      page,
      limit,
      total: settlements.length,
    });
  } catch (error) {
    console.error("Client settlements error:", error);
    res.status(500).json({ error: "Failed to fetch settlements" });
  }
});

/**
 * Generate a secure API key
 */
function generateApiKey(): string {
  const prefix = "jx402";
  const randomBytes = crypto.randomBytes(32);
  const hash = crypto.createHash("sha256").update(randomBytes).digest("hex");
  return `${prefix}_${hash}`;
}

export default router;