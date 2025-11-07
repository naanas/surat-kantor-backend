import express from 'express';
import { supabase } from '../supabaseClient.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();

// [POST] Approve
router.post('/:id/approve', authMiddleware, async (req, res) => {
  const approval_id = req.params.id;
  const approver = req.user;
  const { catatan } = req.body;

  try {
    // 1. Update status approval saat ini jadi 'approved'
    const { data: currentApproval, error: findError } = await supabase
      .from('approvals')
      .update({
        status: 'approved',
        catatan_revisi: catatan,
        updated_at: new Date(),
      })
      .eq('id', approval_id)
      .eq('approver_id', approver.id) // Keamanan: pastikan yang approve adalah pemilik antrian
      .eq('status', 'pending')
      .select()
      .single();

    if (findError || !currentApproval) {
      return res.status(404).json({ error: 'Antrian tidak ditemukan atau sudah diproses' });
    }

    // 2. Cek atasan berikutnya
    const atasan_berikutnya_id = approver.manager_id;

    if (!atasan_berikutnya_id) {
      // FINAL APPROVAL (Tidak ada atasan lagi)
      const { error: suratError } = await supabase
        .from('surat')
        .update({ status: 'approved' })
        .eq('id', currentApproval.surat_id);
      
      if (suratError) throw suratError;
      return res.status(200).json({ message: 'Approval final berhasil. Surat disetujui sepenuhnya.' });

    } else {
      // LANJUT KE ATASAN BERIKUTNYA
      const { error: nextApprovalError } = await supabase
        .from('approvals')
        .insert({
          surat_id: currentApproval.surat_id,
          approver_id: atasan_berikutnya_id,
          status: 'pending',
          urutan_step: currentApproval.urutan_step + 1,
        });
      
      if (nextApprovalError) throw nextApprovalError;
      return res.status(200).json({ message: 'Berhasil diapprove, diteruskan ke atasan berikutnya.' });
    }

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// [POST] Reject
router.post('/:id/reject', authMiddleware, async (req, res) => {
  const approval_id = req.params.id;
  const approver_id = req.user.id;
  const { catatan } = req.body;

  if (!catatan) {
    return res.status(400).json({ error: 'Catatan revisi wajib diisi saat menolak surat' });
  }

  try {
    // 1. Update approval jadi 'rejected'
    const { data: currentApproval, error: findError } = await supabase
      .from('approvals')
      .update({
        status: 'rejected',
        catatan_revisi: catatan,
        updated_at: new Date(),
      })
      .eq('id', approval_id)
      .eq('approver_id', approver_id)
      .eq('status', 'pending')
      .select()
      .single();
    
    if (findError || !currentApproval) {
      return res.status(404).json({ error: 'Antrian tidak ditemukan atau sudah diproses' });
    }

    // 2. Update status surat utama jadi 'rejected'
    await supabase
      .from('surat')
      .update({ status: 'rejected' })
      .eq('id', currentApproval.surat_id);

    res.status(200).json({ message: 'Surat berhasil ditolak' });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;