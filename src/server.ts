import { Server } from 'http';
import type { Request, Response } from 'express';
import mongoose from 'mongoose';
import app from './app';
import config from './app/config';
import { CurtainService } from './app/modules/curtain/curtain.service';
import { User } from './app/modules/user/user.model';

let server: Server;
let dbInitPromise: Promise<void> | null = null;
let seeded = false;

async function ensureDatabaseReady(): Promise<void> {
  if (mongoose.connection.readyState === 1) {
    return;
  }

  if (!dbInitPromise) {
    dbInitPromise = (async () => {
      if (!config.database_url) {
        throw new Error('DATABASE_URL environment variable is not configured.');
      }

      await mongoose.connect(config.database_url);
      console.log(
        '🍃 MongoDB connected successfully to Curtain AI Studio database!',
      );

      if (!seeded) {
        seeded = true;

        // Automatically seed fabric catalog if empty
        try {
          const seedResult = await CurtainService.seedCurtainsIntoDB();
          if (seedResult.seeded) {
            console.log(
              `✨ Seeded ${seedResult.count} initial curtains and fabrics.`,
            );
          }
        } catch (seedErr) {
          console.warn('Fabric seed notice:', seedErr);
        }

        // Automatically seed default Admin user if none exists
        try {
          const existingAdmin = await User.findOne({
            email: 'admin@Curtain AI.ai',
          });
          if (!existingAdmin) {
            await User.create({
              name: 'Curtain AI Studio Admin',
              email: 'admin@Curtain AI.ai',
              password: 'admin123456',
              role: 'admin',
              phone: '+971 52 313 5707',
              location: 'Dubai Design District (d3), UAE',
              bio: 'Chief Store Administrator for Curtain AI Studio Dubai',
              status: 'active',
            });
            console.log(
              '👑 Default Admin user created: admin@Curtain AI.ai / admin123456',
            );
          }
        } catch (adminErr) {
          console.warn('Admin seed notice:', adminErr);
        }
      }
    })().catch((err) => {
      dbInitPromise = null;
      throw err;
    });
  }

  await dbInitPromise;
}

// Local / long-running Node server startup (skipped in Vercel serverless runtime)
if (!process.env.VERCEL) {
  ensureDatabaseReady()
    .then(() => {
      server = app.listen(config.port, () => {
        console.log(
          `🚀 Curtain AI Backend Server is running on port ${config.port}`,
        );
      });
    })
    .catch((err) => {
      console.error('Failed to start server:', err);
    });

  process.on('unhandledRejection', (err) => {
    console.log(`😈 unhandledRejection detected:`, err);
    if (server) {
      server.close(() => {
        process.exit(1);
      });
    }
    process.exit(1);
  });

  process.on('uncaughtException', (err) => {
    console.log(`😈 uncaughtException detected:`, err);
    process.exit(1);
  });
}

// Vercel @vercel/node serverless entry point
export default async function handler(req: Request, res: Response) {
  try {
    await ensureDatabaseReady();
    return app(req, res);
  } catch (err) {
    console.error('Vercel handler database error:', err);
    return res.status(500).json({
      success: false,
      message: 'Backend initialization failed. Check DATABASE_URL configuration.',
    });
  }
}
