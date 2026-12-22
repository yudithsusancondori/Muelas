// Punto de entrada para Vercel
import './zona.js';
import express from 'express';
import { crearApp } from './server/app.js';

const app = crearApp();
app.set('trust proxy', 1); // para ver la IP real de cada visitante
export default app;
