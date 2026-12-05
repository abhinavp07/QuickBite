import { MongoClient } from 'mongodb';
import { mongoSettings } from './config.js';

const { url, dbName } = mongoSettings();

export const mongoClient = new MongoClient(url, {
  serverSelectionTimeoutMS: 3000, // fail fast (e.g. health check) when MongoDB is down
});

export const mongoDb = mongoClient.db(dbName);

export const reviews = mongoDb.collection('reviews');
export const deliveryEvents = mongoDb.collection('delivery_events');

export const closeMongo = () => mongoClient.close();
