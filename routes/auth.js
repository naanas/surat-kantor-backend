import express from 'express';
import { supabase } from '../supabaseClient.js';

const router = express.Router();

// --- HELPER FUNCTION: AUTO-MAPPING MANAGER ---
// Fungsi ini mencari siapa atasan yang tepat berdasarkan role dan unit kerja.
async function findAutoManager(userRole, unitCode) {
  let targetManagerRole = '';

  // Tentukan target role atasan berdasarkan hierarki standar
  switch (userRole) {
    case 'karyawan':
      targetManagerRole = 'lead';
      break;
    case 'lead':
      targetManagerRole = 'manager';
      break;
    case 'manager':
      targetManagerRole = 'kadep';
      break;
    case 'kadep':
      targetManagerRole = 'kadiv';
      break;
    default:
       // Untuk 'kadiv' atau role lain yang paling atas, tidak ada auto-manager
      return null;
  }

  console.log(`[Auto-Map] Mencari atasan dengan role '${targetManagerRole}' di unit '${unitCode}'...`);

  // Cari user di database yang sesuai kriteria (Role Atasan & Unit Kerja Sama)
  // NOTE: Jika ada banyak (misal 2 Manager di 1 unit), ini akan mengambil yang pertama ditemukan.
  const { data: manager, error } = await supabase
    .from('profiles')
    .select('id')
    .eq('role', targetManagerRole)
    .eq('unit_kerja_code', unitCode)
    .limit(1)
    .single();

  if (error || !manager) {
    console.log(`[Auto-Map] GAGAL: Tidak ditemukan atasan yang cocok.`);
    return null;
  }

  console.log(`[Auto-Map] SUKSES: Ditemukan atasan dengan ID ${manager.id}`);
  return manager.id;
}
// ---------------------------------------------

// [POST] Register User Baru dengan Auto-Mapping
router.post('/register', async (req, res) => {
  const { email, password, full_name, role, unit_kerja_code } = req.body;

  // Validasi input dasar
  if (!email || !password || !full_name || !role || !unit_kerja_code) {
    return res.status(400).json({ 
      error: 'Field wajib diisi: email, password, full_name, role, dan unit_kerja_code' 
    });
  }

  try {
    // 1. JALANKAN AUTO-MAPPING
    // Cari calon ID atasan sebelum membuat user
    const autoManagerId = await findAutoManager(role, unit_kerja_code);

    // 2. DAFTAR KE SUPABASE AUTH
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email,
      password,
    });

    if (authError) throw authError;

    if (authData.user) {
      // 3. SIMPAN PROFIL (Termasuk manager_id hasil auto-mapping)
      const { error: profileError } = await supabase
        .from('profiles')
        .insert({
          id: authData.user.id,
          full_name,
          role,
          unit_kerja_code,
          manager_id: autoManagerId // <--- Hasil mapping otomatis masuk ke sini
        });

      if (profileError) {
        // Cleanup: Hapus user auth jika gagal menyimpan profil agar data tidak korup
        await supabase.auth.admin.deleteUser(authData.user.id);
        throw profileError;
      }

      res.status(201).json({
        message: 'Registrasi berhasil',
        user: {
          id: authData.user.id,
          email: authData.user.email,
          role: role,
          unit_kerja: unit_kerja_code,
          manager_id: autoManagerId || 'TIDAK DITEMUKAN (Bisa diset manual nanti)'
        }
      });
    }
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// [POST] Login (Tidak ada perubahan, tetap disertakan agar file lengkap)
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) throw error;

    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', data.user.id)
      .single();

    res.status(200).json({
      message: 'Login berhasil',
      session: data.session,
      user: { ...data.user, profile }
    });
  } catch (error) {
    res.status(401).json({ error: error.message });
  }
});

export default router;