import { supabase } from '../supabaseClient.js';

export const authMiddleware = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      return res.status(401).json({ error: 'Token otorisasi tidak ditemukan' });
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
      return res.status(401).json({ error: 'Format token salah' });
    }

    // Verifikasi token ke Supabase Auth
    const { data: { user }, error } = await supabase.auth.getUser(token);

    if (error || !user) {
      return res.status(401).json({ error: 'Sesi tidak valid atau kadaluwarsa' });
    }

    // Ambil data profil lengkap dari tabel 'profiles'
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single();

    if (profileError || !profile) {
      return res.status(401).json({ error: 'Profil user tidak ditemukan di database' });
    }

    // Lampirkan data profil ke request
    req.user = profile;
    next();
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};