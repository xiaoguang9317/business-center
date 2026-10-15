import {
  BookOpen,
  Brain,
  BriefcaseBusiness,
  Clock,
  Code,
  Coffee,
  Database,
  Dumbbell,
  GraduationCap,
  Headphones,
  Languages,
  Mail,
  Music,
  PenLine,
  Phone,
  Search,
  Send,
  Users,
  type LucideIcon,
} from 'lucide-react'

/** Icons a category can use; the server stores the key. */
export const ICONS: Record<string, LucideIcon> = {
  languages: Languages,
  'book-open': BookOpen,
  database: Database,
  send: Send,
  search: Search,
  phone: Phone,
  code: Code,
  'graduation-cap': GraduationCap,
  brain: Brain,
  'pen-line': PenLine,
  briefcase: BriefcaseBusiness,
  mail: Mail,
  users: Users,
  headphones: Headphones,
  dumbbell: Dumbbell,
  music: Music,
  coffee: Coffee,
  clock: Clock,
}

export const ICON_KEYS = Object.keys(ICONS)

export const iconFor = (key: string): LucideIcon => ICONS[key] ?? Clock
