export interface TokenPair {
  access_token: string;
  refresh_token: string;
  token_type: string;
}

export interface ProfileOut {
  id: number;
  email: string;
  practice_name: string | null;
  slug: string | null;
  timezone: string;
  default_duration_min: number;
  buffer_min: number;
  telegram_connected: boolean;
  photo_url: string | null;
  bio: string | null;
  city: string | null;
  experience_years: number | null;
}

export interface ServiceOut {
  id: number;
  name: string;
  duration_min: number;
  price_rub: number;
  description: string | null;
}

export interface WorkingHoursOut {
  id: number;
  weekday: number; // 0 = понедельник
  start_min: number;
  end_min: number;
}

export interface TimeOffOut {
  id: number;
  date: string; // ISO date
  reason: string | null;
}

export interface PublicServiceOut {
  id: number;
  name: string;
  duration_min: number;
  price_rub: number;
  description: string | null;
}

export interface PublicMasterOut {
  practice_name: string | null;
  slug: string;
  timezone: string;
  buffer_min: number;
  photo_url: string | null;
  bio: string | null;
  city: string | null;
  experience_years: number | null;
  rating_avg: number | null;
  reviews_count: number;
  services: PublicServiceOut[];
}

export interface PublicReviewOut {
  name: string;
  rating: number;
  text: string | null;
  created_at: string;
}

export interface ReviewOut {
  id: number;
  client_name: string;
  rating: number | null;
  text: string | null;
  status: "pending" | "published" | "hidden";
  submitted_at: string | null;
  created_at: string;
}

export interface SlotsOut {
  date: string;
  slots: string[]; // "HH:MM"
}

export interface BookingCreatedOut {
  manage_token: string;
  status: string;
  starts_at: string; // ISO UTC
  service_name: string;
  practice_name: string | null;
}

export interface ManageBookingOut {
  practice_name: string | null;
  service_name: string;
  starts_at: string;
  status: string;
  client_name: string;
}

export interface BookingClientOut {
  id: number;
  name: string;
  phone: string;
}

export interface BookingServiceOut {
  id: number;
  name: string;
  duration_min: number;
}

export type BookingStatus = "pending" | "confirmed" | "cancelled" | "done" | "no_show";

export interface BookingOut {
  id: number;
  starts_at: string;
  status: BookingStatus;
  source: string;
  client: BookingClientOut;
  service: BookingServiceOut;
}

export interface ClientListOut {
  id: number;
  name: string;
  phone: string;
  telegram_connected: boolean;
  visits: number;
  last_visit: string | null;
}

export interface BookingHistoryOut {
  id: number;
  starts_at: string;
  status: BookingStatus;
  service_name: string;
}

export interface NoteOut {
  id: number;
  text: string;
  flags: string[];
  booking_id: number | null;
  created_at: string;
}

export interface ClientDetailOut {
  id: number;
  name: string;
  phone: string;
  telegram_connected: boolean;
  history: BookingHistoryOut[];
  notes: NoteOut[];
}

export interface StatsBookingItem {
  id: number;
  starts_at: string;
  client_name: string;
  service_name: string;
}

export interface StatsOut {
  today: {
    count: number;
    next_booking: StatsBookingItem | null;
    upcoming: StatsBookingItem[];
    free_windows: [string, string][];
  };
  week: { bookings_count: number; revenue_rub: number; occupancy_pct: number };
  clients: {
    new_30d: number;
    repeat_share_pct: number;
    sleeping: { id: number; name: string; last_visit: string }[];
  };
  pending_requests: number;
}

export interface FreeWindowsOut {
  date: string;
  windows: [string, string][];
}
