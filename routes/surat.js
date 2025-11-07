import express from 'express';
import { supabase } from '../supabaseClient.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();

// [POST] Membuat surat baru
router.post('/', authMiddleware, async (req, res) => {
  const { jenis_surat, perihal, data_surat } = req.body;
  const pembuat = req.user;

  if (!jenis_surat || !perihal || !data_surat) {
    return res.status(400).json({ error: 'Semua field wajib diisi' });
  }

  try {
    // 1. Buat surat
    const { data: surat, error: suratError } = await supabase
      .from('surat')
      .insert({
        jenis_surat,
        perihal,
        data_surat,
        status: 'pending',
        pembuat_id: pembuat.id,
      })
      .select()
      .single();

    if (suratError) throw suratError;

    // 2. Cek atasan
    const atasan_id = pembuat.manager_id;

    if (!atasan_id) {
      // Jika tidak ada atasan, langsung auto-approve
      const { data: finalSurat } = await supabase
        .from('surat')
        .update({ status: 'approved' })
        .eq('id', surat.id)
        .select();
      return res.status(201).json({
        message: 'Surat dibuat dan auto-approved (tidak ada atasan)',
        data: finalSurat
      });
    }

    // 3. Buat approval untuk atasan
    const { error: approvalError } = await supabase.from('approvals').insert({
      surat_id: surat.id,
      approver_id: atasan_id,
      status: 'pending',
      urutan_step: 1,
    });

    if (approvalError) throw approvalError;

    res.status(201).json({ message: 'Surat berhasil dibuat dan dikirim ke atasan', data: surat });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// [GET] Lihat surat SAYA
router.get('/saya', authMiddleware, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('surat')
      .select('*')
      .eq('pembuat_id', req.user.id)
      .order('created_at', { ascending: false });

    if (error) throw error;
    res.status(200).json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// [GET] Lihat antrian approval SAYA
router.get('/antrian', authMiddleware, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('approvals')
      .select(`
        *,
        surat (id, jenis_surat, perihal, status, data_surat, created_at, pembuat:profiles(full_name))
      `)
      .eq('approver_id', req.user.id)
      .eq('status', 'pending')
      .order('created_at', { ascending: true });

    if (error) throw error;
    res.status(200).json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;