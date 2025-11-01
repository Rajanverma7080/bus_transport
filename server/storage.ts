import { users, routes, userFavorites, otpVerifications, type User, type InsertUser, type Route, type InsertRoute, type UserFavorite, type InsertUserFavorite, type OtpVerification, type InsertOtpVerification } from "@shared/schema";
import { db } from "./db";
import { eq, and, gt, lt } from "drizzle-orm";

export interface IStorage {
  // Users
  getUser(id: string): Promise<User | undefined>;
  getUserByPhone(phone: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  updateUser(id: string, updates: Partial<InsertUser>): Promise<User>;
  updateUserLocation(id: string, latitude: string, longitude: string): Promise<User>;
  verifyUserPhone(id: string): Promise<User>;
  
  // Routes
  getRoutes(): Promise<Route[]>;
  getRoute(id: string): Promise<Route | undefined>;
  createRoute(route: InsertRoute): Promise<Route>;
  
  // User Favorites
  getUserFavorites(userId: string): Promise<UserFavorite[]>;
  addUserFavorite(favorite: InsertUserFavorite): Promise<UserFavorite>;
  removeUserFavorite(userId: string, routeId: string): Promise<void>;
  
  // OTP Verification
  createOtpVerification(otp: InsertOtpVerification): Promise<OtpVerification>;
  getValidOtp(phone: string, otpCode: string): Promise<OtpVerification | undefined>;
  markOtpAsUsed(id: string): Promise<void>;
  cleanupExpiredOtps(): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  constructor() {
    // Initialize with dummy routes on first run
    this.initializeRoutes();
  }

  private async initializeRoutes() {
    try {
      // Check if routes already exist
      const existingRoutes = await db.select().from(routes);
      if (existingRoutes.length > 0) {
        return; // Routes already initialized
      }

      const dummyRoutes: InsertRoute[] = [
        {
          number: "Route #42",
          fromLocation: "Chandigarh",
          toLocation: "Mohali",
          duration: "25 min",
          distance: "12.5 km",
          seats: "24 seats",
          status: "Active",
          category: ["popular"] as string[]
        },
        {
          number: "Route #108",
          fromLocation: "Gurudwara Sahib",
          toLocation: "Golden Temple",
          duration: "45 min",
          distance: "18.2 km",
          seats: "30 seats",
          status: "En Route",
          category: ["religious"] as string[]
        },
        {
          number: "Route #156",
          fromLocation: "Ludhiana",
          toLocation: "Delhi",
          duration: "180 min",
          distance: "95.4 km",
          seats: "40 seats",
          status: "Delayed",
          category: ["highway", "popular"] as string[]
        }
      ];

      await db.insert(routes).values(dummyRoutes);
    } catch (error) {
      console.log('Routes may already be initialized or error occurred:', error);
    }
  }

  // Users
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user || undefined;
  }

  async getUserByPhone(phone: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.phone, phone));
    return user || undefined;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(insertUser)
      .returning();
    return user;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user || undefined;
  }

  async updateUser(id: string, updates: Partial<InsertUser>): Promise<User> {
    const [user] = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, id))
      .returning();
    return user;
  }

  async updateUserLocation(id: string, latitude: string, longitude: string): Promise<User> {
    const [user] = await db
      .update(users)
      .set({ currentLatitude: latitude, currentLongitude: longitude })
      .where(eq(users.id, id))
      .returning();
    return user;
  }

  async verifyUserPhone(id: string): Promise<User> {
    const [user] = await db
      .update(users)
      .set({ isPhoneVerified: true })
      .where(eq(users.id, id))
      .returning();
    return user;
  }

  // OTP Verification methods
  async createOtpVerification(insertOtp: InsertOtpVerification): Promise<OtpVerification> {
    const [otp] = await db
      .insert(otpVerifications)
      .values(insertOtp)
      .returning();
    return otp;
  }

  async getValidOtp(phone: string, otpCode: string): Promise<OtpVerification | undefined> {
    const [otp] = await db
      .select()
      .from(otpVerifications)
      .where(
        and(
          eq(otpVerifications.phone, phone),
          eq(otpVerifications.otpCode, otpCode),
          eq(otpVerifications.isUsed, false),
          gt(otpVerifications.expiresAt, new Date())
        )
      );
    return otp || undefined;
  }

  async markOtpAsUsed(id: string): Promise<void> {
    await db
      .update(otpVerifications)
      .set({ isUsed: true })
      .where(eq(otpVerifications.id, id));
  }

  async cleanupExpiredOtps(): Promise<void> {
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    await db
      .delete(otpVerifications)
      .where(
        and(
          eq(otpVerifications.isUsed, true),
          // Delete used OTPs older than 24 hours  
          lt(otpVerifications.createdAt, oneDayAgo)
        )
      );
  }

  // Routes
  async getRoutes(): Promise<Route[]> {
    return await db.select().from(routes);
  }

  async getRoute(id: string): Promise<Route | undefined> {
    const [route] = await db.select().from(routes).where(eq(routes.id, id));
    return route || undefined;
  }

  async createRoute(insertRoute: InsertRoute): Promise<Route> {
    const [route] = await db
      .insert(routes)
      .values(insertRoute)
      .returning();
    return route;
  }

  // User Favorites
  async getUserFavorites(userId: string): Promise<UserFavorite[]> {
    return await db
      .select()
      .from(userFavorites)
      .where(eq(userFavorites.userId, userId));
  }

  async addUserFavorite(insertFavorite: InsertUserFavorite): Promise<UserFavorite> {
    const [favorite] = await db
      .insert(userFavorites)
      .values(insertFavorite)
      .returning();
    return favorite;
  }

  async removeUserFavorite(userId: string, routeId: string): Promise<void> {
    await db
      .delete(userFavorites)
      .where(
        and(
          eq(userFavorites.userId, userId),
          eq(userFavorites.routeId, routeId)
        )
      );
  }
}

export const storage = new DatabaseStorage();
