import express from "express";
import cors from "cors";
import helmet from "helmet";
import dotenv from "dotenv";
import rateLimit from "express-rate-limit";
import clientsRouter from "./routes/clients.routes";
import wrapperRouter from "./routes/wrapper.routes";

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

// Security middleware
app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || "http://localhost:3000",
  credentials: true,
}));

// Body parsing
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// Global rate limiting
const globalRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: "Too many requests from this IP, please try again later.",
  standardHeaders: true,
  legacyHeaders: false,
});

app.use("/api/", globalRateLimit);

// Health check endpoint
app.get("/health", (req, res) => {
  res.json({
    status: "healthy",
    service: "jatevo-x402-payment-backend",
    timestamp: new Date().toISOString(),
  });
});

// API Routes
app.use("/api/clients", clientsRouter);
app.use("/api/wrapper", wrapperRouter);

// Platform info endpoint
app.get("/api/info", (req, res) => {
  res.json({
    name: "Jatevo x402 Payment Platform",
    version: "1.0.0",
    description: "Turn any API into a pay-per-use service with x402 payments",
    features: [
      "Automatic payment verification",
      "20% platform fee",
      "80% instant settlement to clients",
      "Support for Base and Solana networks",
      "Real-time webhooks",
      "Comprehensive analytics",
    ],
    networks: {
      base: {
        chainId: 8453,
        currency: "USDC",
        contractAddress: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      },
      solana: {
        network: "mainnet-beta",
        currency: "USDC",
        mintAddress: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
      },
    },
    documentation: "https://docs.jatevo.ai/x402-payment",
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: "Not found",
    message: `The endpoint ${req.method} ${req.path} does not exist`,
  });
});

// Error handler
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error("Server error:", err);
  res.status(err.status || 500).json({
    error: "Internal server error",
    message: err.message || "Something went wrong",
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════════════╗
║     Jatevo x402 Payment Platform - Backend      ║
╚══════════════════════════════════════════════════╝

🚀 Server running on http://localhost:${PORT}
📝 API Documentation: http://localhost:${PORT}/api/info
💰 Platform Fee: 20%
🔗 Supported Networks: Base, Solana

Environment:
- NODE_ENV: ${process.env.NODE_ENV || "development"}
- Database: ${process.env.DATABASE_URL ? "Connected" : "Not configured"}
- Platform Wallet: ${process.env.PLATFORM_WALLET_ADDRESS || "Not configured"}

API Endpoints:
- POST   /api/clients/register      - Register new client
- GET    /api/clients              - List all clients
- GET    /api/clients/:id          - Get client details
- PATCH  /api/clients/:id          - Update client
- GET    /api/clients/:id/stats    - Get client statistics
- ALL    /api/wrapper/:clientId/*  - Wrapper endpoint for clients

Ready to monetize APIs with x402! 🎉
  `);
});

export default app;