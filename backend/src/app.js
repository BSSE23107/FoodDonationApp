import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

// ===== Fix for ES Modules + Windows (.env loading) =====
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Explicitly load .env from backend root
dotenv.config({ path: path.resolve(__dirname, "../.env") });


// ===== Import DB + Routes =====
import { createDB } from "./config/db.js";

import familiesRoutes from "./routes/families.js";
import inventoryRoutes from "./routes/inventory.js";
import transactionsRoutes from "./routes/transactions.js";

// ===== Create Express App =====
export const createApp = async () => {
  const app = express();

  // Create DB connection pool
  const db = await createDB();

  // Middleware
  app.use(cors());
  app.use(express.json());

  // Optional health check (useful for AWS / EC2)
  app.get("/", (req, res) => {
    res.send("ReliefTrack Backend API is running");
  });

  // API Routes
  app.use("/api/families", familiesRoutes(db));
  app.use("/api/inventory", inventoryRoutes(db));
  app.use("/api/transactions", transactionsRoutes(db));

  return app;
};
