import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';

import authRoutes from './routes/auth.js';
import suratRoutes from './routes/surat.js';
import approvalRoutes from './routes/approval.js';

dotenv.config();

const app = express();
const port = process.env.PORT || 8080;

app.use(cors());
app.use(express.json());

// Routes Utama
app.use('/api/auth', authRoutes);
app.use('/api/surat', suratRoutes);
app.use('/api/approval', approvalRoutes);

app.get('/', (req, res) => {
  res.send('API Sistem Surat Kantor Berjalan');
});

app.listen(port, () => {
  console.log(`Server berjalan di http://localhost:${port}`);
});