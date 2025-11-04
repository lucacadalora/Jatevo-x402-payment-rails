import { Router, Request, Response } from "express";
import { db, schema } from "../db";
import { eq } from "drizzle-orm";
import { authenticateClient, x402PaymentMiddleware } from "../middleware/x402.middleware";
import axios, { AxiosError } from "axios";

const router = Router();

/**
 * Dynamic wrapper endpoint - routes to client services after payment
 * ALL /api/wrapper/:clientId/*
 */
router.all("/:clientId/*", authenticateClient, x402PaymentMiddleware, async (req: Request, res: Response) => {
  try {
    const client = req.client;
    const payment = req.payment;
    const settlementId = req.settlementId;
    
    // Extract the actual path to forward to client API
    const clientPath = req.params[0] || "/";
    const targetUrl = `${client.apiEndpoint}${clientPath}`;
    
    console.log(`[Wrapper] Proxying request to ${targetUrl}`);
    console.log(`[Wrapper] Settlement ID: ${settlementId}`);
    console.log(`[Wrapper] Payment from: ${payment?.from}`);
    
    // Prepare headers to forward (exclude sensitive ones)
    const forwardHeaders = { ...req.headers };
    delete forwardHeaders["x-payment"];
    delete forwardHeaders["x-payment-response"];
    delete forwardHeaders["x-api-key"];
    delete forwardHeaders.host;
    delete forwardHeaders.connection;
    
    // Add custom headers for client to identify the request
    forwardHeaders["x-jatevo-settlement-id"] = settlementId;
    forwardHeaders["x-jatevo-payer-address"] = payment?.from;
    forwardHeaders["x-jatevo-payment-network"] = payment?.network;
    
    // Track request start time
    const startTime = Date.now();
    
    try {
      // Forward the request to client's API
      const response = await axios({
        method: req.method as any,
        url: targetUrl,
        headers: forwardHeaders,
        data: req.body,
        params: req.query,
        timeout: 30000, // 30 second timeout
        maxRedirects: 0,
        validateStatus: () => true, // Accept any status code
      });
      
      const responseTime = Date.now() - startTime;
      
      // Update settlement with response info
      await db
        .update(schema.settlements)
        .set({
          responseStatus: response.status,
          responseData: response.data,
        })
        .where(eq(schema.settlements.id, settlementId!));
      
      // Track API usage
      await db.insert(schema.apiUsage).values({
        clientId: client.id,
        settlementId: settlementId!,
        endpoint: clientPath,
        method: req.method,
        statusCode: response.status,
        responseTime,
        userAgent: req.headers["user-agent"] || null,
        ipAddress: req.ip || null,
      });
      
      // Add wrapper metadata to response headers
      res.set({
        "X-Jatevo-Settlement-Id": settlementId!,
        "X-Jatevo-Response-Time": responseTime.toString(),
        "X-Jatevo-Client": client.name,
        "X-Powered-By": "Jatevo x402 Payment Wrapper",
      });
      
      // Forward response headers (excluding some)
      Object.keys(response.headers).forEach(key => {
        if (!["content-encoding", "transfer-encoding", "connection"].includes(key.toLowerCase())) {
          res.set(key, response.headers[key]);
        }
      });
      
      // Send response
      res.status(response.status).json(response.data);
      
      console.log(`[Wrapper] ✓ Request completed: ${response.status} in ${responseTime}ms`);
    } catch (proxyError) {
      const error = proxyError as AxiosError;
      const responseTime = Date.now() - startTime;
      
      console.error(`[Wrapper] Proxy error:`, error.message);
      
      // Update settlement with error
      await db
        .update(schema.settlements)
        .set({
          responseStatus: error.response?.status || 500,
          errorMessage: error.message,
        })
        .where(eq(schema.settlements.id, settlementId!));
      
      // Track failed API usage
      await db.insert(schema.apiUsage).values({
        clientId: client.id,
        settlementId: settlementId!,
        endpoint: clientPath,
        method: req.method,
        statusCode: error.response?.status || 500,
        responseTime,
        userAgent: req.headers["user-agent"] || null,
        ipAddress: req.ip || null,
      });
      
      // Return appropriate error response
      if (error.response) {
        // Client API returned an error
        res.status(error.response.status).json({
          error: "Client API error",
          message: error.response.data || error.message,
          settlementId,
        });
      } else if (error.code === "ECONNABORTED") {
        // Request timeout
        res.status(504).json({
          error: "Gateway timeout",
          message: "Client API did not respond in time",
          settlementId,
        });
      } else {
        // Network or other error
        res.status(502).json({
          error: "Bad gateway",
          message: "Failed to reach client API",
          settlementId,
        });
      }
    }
  } catch (error) {
    console.error("[Wrapper] Unexpected error:", error);
    res.status(500).json({
      error: "Internal server error",
      message: "Failed to process request",
    });
  }
});

/**
 * Get wrapper endpoint information
 * GET /api/wrapper/info
 */
router.get("/info", (req: Request, res: Response) => {
  res.json({
    name: "Jatevo x402 Payment Wrapper",
    version: "1.0.0",
    description: "Payment wrapper platform for x402 API monetization",
    platformFee: "20%",
    supportedNetworks: ["base", "solana"],
    documentation: "https://docs.jatevo.ai/x402-wrapper",
    contact: "support@jatevo.ai",
  });
});

/**
 * Health check for wrapper service
 * GET /api/wrapper/health
 */
router.get("/health", async (req: Request, res: Response) => {
  try {
    // Check database connection
    await db.query.clients.findFirst();
    
    res.json({
      status: "healthy",
      timestamp: new Date().toISOString(),
      service: "x402-payment-wrapper",
    });
  } catch (error) {
    res.status(503).json({
      status: "unhealthy",
      timestamp: new Date().toISOString(),
      error: "Database connection failed",
    });
  }
});

export default router;