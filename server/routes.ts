import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertUserSchema, insertRouteSchema, insertUserFavoriteSchema, insertOtpVerificationSchema } from "@shared/schema";
import { z } from "zod";

// Helper function to generate 6-digit OTP
function generateOtp(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

// Validation schemas
const sendOtpSchema = z.object({
  phone: z.string().regex(/^\+91\d{10}$/, "Phone must be in format +91XXXXXXXXXX")
});

const verifyOtpSchema = z.object({
  phone: z.string().regex(/^\+91\d{10}$/, "Phone must be in format +91XXXXXXXXXX"),
  otpCode: z.string().length(6, "OTP must be 6 digits"),
  userName: z.string().min(1, "Name is required").optional()
});

export async function registerRoutes(app: Express): Promise<Server> {
  // OTP API
  app.post("/api/otp/send", async (req, res) => {
    try {
      const { phone } = sendOtpSchema.parse(req.body);
      const otpCode = generateOtp();
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes from now
      
      // Store OTP in database
      await storage.createOtpVerification({
        phone,
        otpCode,
        expiresAt,
        isUsed: false
      });
      
      // In production, send SMS here
      console.log(`OTP for ${phone}: ${otpCode}`);
      
      res.json({ 
        message: "OTP sent successfully",
        // For development, return the OTP (remove in production)
        otpCode: process.env.NODE_ENV === 'development' ? otpCode : undefined
      });
    } catch (error) {
      console.error("Send OTP error:", error);
      res.status(400).json({ error: "Failed to send OTP" });
    }
  });
  
  app.post("/api/otp/verify", async (req, res) => {
    try {
      const { phone, otpCode, userName } = verifyOtpSchema.parse(req.body);
      
      // Check if OTP is valid
      const validOtp = await storage.getValidOtp(phone, otpCode);
      if (!validOtp) {
        return res.status(400).json({ error: "Invalid or expired OTP" });
      }
      
      // Check if user already exists
      let user = await storage.getUserByPhone(phone);
      
      if (!user && !userName) {
        // New user but no name provided - return success with requiresName flag
        return res.status(200).json({ 
          requiresName: true, 
          message: "Additional information required" 
        });
      }
      
      // Perform user creation/verification first
      if (!user && userName) {
        // Create new user if doesn't exist and name provided
        user = await storage.createUser({
          name: userName,
          phone: phone,
          userType: "rider",
          isPhoneVerified: true
        });
      } else if (user && !user.isPhoneVerified) {
        // Verify existing user's phone
        user = await storage.verifyUserPhone(user.id);
      }
      
      if (!user) {
        return res.status(500).json({ error: "User verification failed" });
      }
      
      // Only consume OTP after successful user creation/verification
      await storage.markOtpAsUsed(validOtp.id);
      
      res.json({ 
        message: "OTP verified successfully",
        user: {
          id: user.id,
          name: user.name,
          phone: user.phone,
          isPhoneVerified: user.isPhoneVerified
        }
      });
    } catch (error) {
      console.error("Verify OTP error:", error);
      res.status(400).json({ error: "Failed to verify OTP" });
    }
  });
  
  // Routes API
  app.get("/api/routes", async (req, res) => {
    try {
      const routes = await storage.getRoutes();
      res.json(routes);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch routes" });
    }
  });

  app.get("/api/routes/:id", async (req, res) => {
    try {
      const route = await storage.getRoute(req.params.id);
      if (!route) {
        return res.status(404).json({ error: "Route not found" });
      }
      res.json(route);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch route" });
    }
  });

  app.post("/api/routes", async (req, res) => {
    try {
      const validatedData = insertRouteSchema.parse(req.body);
      const route = await storage.createRoute(validatedData);
      res.status(201).json(route);
    } catch (error) {
      res.status(400).json({ error: "Invalid route data" });
    }
  });

  // Users API
  app.get("/api/users/:id", async (req, res) => {
    try {
      const user = await storage.getUser(req.params.id);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      res.json(user);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch user" });
    }
  });

  app.post("/api/users", async (req, res) => {
    try {
      const validatedData = insertUserSchema.parse(req.body);
      const user = await storage.createUser(validatedData);
      res.status(201).json(user);
    } catch (error) {
      res.status(400).json({ error: "Invalid user data" });
    }
  });

  // Location API
  app.put("/api/users/:id/location", async (req, res) => {
    try {
      const locationSchema = z.object({
        latitude: z.number().min(-90).max(90),
        longitude: z.number().min(-180).max(180),
        userPhone: z.string().min(1, "User phone is required for authorization")
      });
      
      const { latitude, longitude, userPhone } = locationSchema.parse(req.body);
      const userId = req.params.id;
      
      // Basic authorization: verify the user exists and phone matches exactly
      const existingUser = await storage.getUser(userId);
      if (!existingUser) {
        return res.status(404).json({ error: "User not found" });
      }
      
      // Enforce phone verification - phone must match the user's verified phone
      if (existingUser.phone !== userPhone || !existingUser.isPhoneVerified) {
        return res.status(403).json({ error: "Unauthorized: phone verification required" });
      }
      
      const user = await storage.updateUserLocation(userId, latitude.toString(), longitude.toString());
      
      res.json({
        message: "Location updated successfully",
        user: {
          id: user.id,
          name: user.name,
          currentLatitude: user.currentLatitude,
          currentLongitude: user.currentLongitude
        }
      });
    } catch (error) {
      console.error("Update location error:", error);
      res.status(400).json({ error: "Failed to update location" });
    }
  });

  // User Favorites API
  app.get("/api/users/:userId/favorites", async (req, res) => {
    try {
      const favorites = await storage.getUserFavorites(req.params.userId);
      res.json(favorites);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch favorites" });
    }
  });

  app.post("/api/users/:userId/favorites", async (req, res) => {
    try {
      const validatedData = insertUserFavoriteSchema.parse({
        ...req.body,
        userId: req.params.userId
      });
      const favorite = await storage.addUserFavorite(validatedData);
      res.status(201).json(favorite);
    } catch (error) {
      res.status(400).json({ error: "Invalid favorite data" });
    }
  });

  app.delete("/api/users/:userId/favorites/:routeId", async (req, res) => {
    try {
      await storage.removeUserFavorite(req.params.userId, req.params.routeId);
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: "Failed to remove favorite" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
