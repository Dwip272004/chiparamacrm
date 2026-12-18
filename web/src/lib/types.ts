export type Role = 'admin' | 'manager' | 'recruiter' | 'viewer'
export interface Member { user_id: string; email: string; full_name: string | null; role: Role; is_active: boolean }
export interface NoteHit { source: string; body: string; at: string | null; who?: string | null }
export interface CandidateRow {
  /** matching notes, only when filtering by notes */
  note_hits?: NoteHit[] | null
  /** date first added to the database (from search results) */
  added_at?: string | null
  created_at?: string; rc_created_at?: string | null
  /** standard "City, State, Country" name */
  location?: string | null
  id: string; full_name: string; email: string | null; phone: string | null; current_position: string | null
  current_organization: string | null; city: string | null; state: string | null; country: string | null
  skills: string[]; experience_years: number | null; rc_updated_at: string | null; sync_status: string; off_limit: boolean; has_resume?: boolean; has_linkedin?: boolean
}
export interface Candidate extends CandidateRow {
  first_name: string | null; last_name: string | null; linkedin_url: string | null; notice_period: string | null
  current_salary: number | null; expected_salary: number | null; source: string | null; rc_id: string | null
  raw?: { resume?: { filename: string; file_link: string } | null } | null
  tags?: string[] | null; phone_2?: string | null; phone_3?: string | null; alt_email?: string | null; recruiter_profile_url?: string | null; open_to_work?: boolean | null
}
export interface Job {
  id: string; rc_id: string | null; name: string; status: string | null; company_name: string | null; company_rc_id: string | null
  description: string | null; city: string | null; state: string | null; country: string | null; work_mode: string | null
  employment_type: string | null; openings: number | null; min_experience: number | null; max_experience: number | null
  min_salary: number | null; max_salary: number | null; skills: string[]; pipeline_id: string | null; sync_status: string
  rc_updated_at: string | null; created_at: string; priority?: 'urgent' | 'high' | 'normal' | 'low'
  job_code?: string | null; open_date?: string | null; rc_created_at?: string | null; currency?: string | null
  raw_jd?: string | null; intake_note?: string | null; summary?: string | null; responsibilities?: string | null; requirements?: string | null; compensation?: string | null; experience?: string | null
  pay_rate?: string | null; bill_rate?: string | null; submitted_by_name?: string | null; reviewed_by_name?: string | null; origin?: string | null
}
export interface Stage { id: string; pipeline_id: string; name: string; sort_order: number; rc_stage_id: string }
export interface JobCandidate {
  id: string; candidate_id: string; job_id: string; stage_id: string | null; stage_name: string | null
  stage_updated_at: string | null; sync_status: string; assigned_at?: string | null; created_at?: string
}
export interface Note {
  id: string; description: string; note_type: string | null; created_by_name: string | null; created_at: string
  rc_updated_at: string | null; sync_status: string; candidate_id: string | null; job_id: string | null
}
export interface Task {
  id: string; title: string; description: string | null; status: string; due_at: string | null; assigned_to: string | null
  candidate_id: string | null; job_id: string | null; completed_at: string | null
}
