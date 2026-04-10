
ALTER TABLE public.businesses 
ADD COLUMN IF NOT EXISTS open_time TIME DEFAULT '09:00',
ADD COLUMN IF NOT EXISTS close_time TIME DEFAULT '17:00',
ADD COLUMN IF NOT EXISTS open_days TEXT[] DEFAULT ARRAY['monday','tuesday','wednesday','thursday','friday'];
