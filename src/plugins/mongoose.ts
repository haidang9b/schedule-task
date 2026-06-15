import mongoose from 'mongoose';
import { getEnv } from '../config/env';

export async function connectMongoose(): Promise<void> {
  const { MONGODB_URI } = getEnv();
  await mongoose.connect(MONGODB_URI, {
    serverSelectionTimeoutMS: 5000,
  });
}

export async function disconnectMongoose(): Promise<void> {
  await mongoose.disconnect();
}
