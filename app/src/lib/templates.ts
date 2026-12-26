import { Code, Mail, PenLine, Search } from "lucide-react";
import type { LucideIcon } from "lucide-react";

export interface Template {
  id: string;
  icon: LucideIcon;
  title: string;
  about: string;
  name: string;
  goal: string;
}

/** Starting points. The exact metric is agreed with the agent during setup. */
export const TEMPLATES: Template[] = [
  {
    id: "seo",
    icon: Search,
    title: "SEO",
    about: "More people find your site through search",
    name: "SEO",
    goal: "Grow the number of people who find my site through search each week. Count clicks, not impressions. Never buy links or mass-produce pages.",
  },
  {
    id: "email",
    icon: Mail,
    title: "Cold email",
    about: "More interested replies, not more email",
    name: "Cold email",
    goal: "Raise the share of people who reply with interest to my cold emails. Count replies, not opens. Keep the volume low, honour every opt-out at once, and let me approve each new audience and message.",
  },
  {
    id: "coding",
    icon: Code,
    title: "Coding agent",
    about: "Your agent solves more tasks",
    name: "Coding agent",
    goal: "Raise the share of held-out tasks my coding agent solves by improving its prompt, tools, and retry logic. Do not raise the cost of each solved task, and never tune on the held-out tasks.",
  },
  {
    id: "blank",
    icon: PenLine,
    title: "Write your own",
    about: "Any goal with a number you can check",
    name: "",
    goal: "",
  },
];
