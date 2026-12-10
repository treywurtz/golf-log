exports.supabase = { storage: { from: () => ({ createSignedUrl: async () => ({ data: null }) }) } };
