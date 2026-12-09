export interface ParsedTaskItem {
  title: string;
  milestone: string;
  priority: "low" | "medium" | "high" | "urgent";
  status: "todo" | "done";
  sortOrder: number;
}

export interface ParsedMilestone {
  name: string;
  tasks: ParsedTaskItem[];
}

/**
 * Parses a markdown checklist containing Milestone headings and `- [ ] ...` task lines
 * while preserving exact top-to-bottom order via `sortOrder`.
 */
export function parseMilestoneChecklist(markdown: string): {
  milestones: ParsedMilestone[];
  tasks: ParsedTaskItem[];
} {
  const lines = markdown.split(/\r?\n/);
  const milestones: ParsedMilestone[] = [];
  const tasks: ParsedTaskItem[] = [];

  let currentMilestone = "General";
  let currentPriority: "low" | "medium" | "high" | "urgent" = "medium";
  let order = 1;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Detect milestone header (e.g. "Milestone 1 — Security & Authentication (10 tasks)")
    const milestoneMatch = line.match(/^(?:#{1,4}\s*)?(Milestone\s+\d+[^(\n]*)(?:\(\d+\s*tasks?\))?$/i);
    if (milestoneMatch) {
      currentMilestone = milestoneMatch[1]!.trim();
      currentPriority = "medium";
      milestones.push({ name: currentMilestone, tasks: [] });
      continue;
    }

    // Detect standalone priority label
    if (/^critical$/i.test(line)) {
      currentPriority = "urgent";
      continue;
    }
    if (/^high$/i.test(line)) {
      currentPriority = "high";
      continue;
    }

    // Detect task checkbox line: "- [ ] ..." or "- [x] ..."
    const taskMatch = line.match(/^-\s*\[([ xX])\]\s+(.+)$/);
    if (taskMatch) {
      const isDone = taskMatch[1]!.toLowerCase() === "x";
      const title = taskMatch[2]!.trim();
      const item: ParsedTaskItem = {
        title,
        milestone: currentMilestone,
        priority: currentPriority,
        status: isDone ? "done" : "todo",
        sortOrder: order++,
      };
      tasks.push(item);

      let target = milestones.find((m) => m.name === currentMilestone);
      if (!target) {
        target = { name: currentMilestone, tasks: [] };
        milestones.push(target);
      }
      target.tasks.push(item);
    }
  }

  return { milestones, tasks };
}

export const CALIBRATION_ROADMAP_PRESET = `Milestone 1 — Security & Authentication (10 tasks)
Critical
- [ ] SEC-01 — Remove hardcoded credentials.
- [ ] SEC-02 — Rotate exposed staff passwords.
- [ ] SEC-03 — Implement Supabase Authentication.
- [ ] SEC-04 — Implement secure login and logout.
- [ ] SEC-05 — Implement password reset and recovery.
- [ ] SEC-06 — Implement role-based access control.
- [ ] SEC-07 — Implement secure session management.
- [ ] SEC-08 — Configure Supabase Row Level Security (RLS).
- [ ] SEC-09 — Implement input validation and sanitization.
- [ ] SEC-10 — Implement administrative audit logging.
Milestone 2 — Database & Backend (10 tasks)
- [ ] DB-01 — Audit existing Supabase database.
- [ ] DB-02 — Review existing database tables.
- [ ] DB-03 — Design structured database architecture.
- [ ] DB-04 — Create staff profiles table.
- [ ] DB-05 — Create attendance records table.
- [ ] DB-06 — Create attendance correction requests table.
- [ ] DB-07 — Create due dates and notifications tables.
- [ ] DB-08 — Create administrative audit logs table.
- [ ] DB-09 — Implement database constraints and indexes.
- [ ] DB-10 — Implement safe data migration and backup procedures.
Milestone 3 — Staff Portal Enhancement (12 tasks)
- [ ] ST-01 — Redesign Staff Dashboard.
- [ ] ST-02 — Implement staff profile management.
- [ ] ST-03 — Improve attendance marking.
- [ ] ST-04 — Prevent duplicate attendance submissions.
- [ ] ST-05 — Implement attendance calendar.
- [ ] ST-06 — Implement monthly attendance summary.
- [ ] ST-07 — Improve attendance history and filtering.
- [ ] ST-08 — Implement attendance correction requests.
- [ ] ST-09 — Implement correction request tracking.
- [ ] ST-10 — Implement due-date reminders.
- [ ] ST-11 — Implement notification centre.
- [ ] ST-12 — Improve mobile responsiveness.
Milestone 4 — Quality Manager Portal (12 tasks)
- [ ] QM-01 — Redesign Quality Manager Dashboard.
- [ ] QM-02 — Implement employee management.
- [ ] QM-03 — Implement employee attendance overview.
- [ ] QM-04 — Implement individual attendance management.
- [ ] QM-05 — Implement attendance correction approvals.
- [ ] QM-06 — Implement due-date management.
- [ ] QM-07 — Implement staff activity monitoring.
- [ ] QM-08 — Implement attendance reports.
- [ ] QM-09 — Implement monthly and date-range reports.
- [ ] QM-10 — Implement CSV and Excel exports.
- [ ] QM-11 — Implement administrative activity logs.
- [ ] QM-12 — Improve QM dashboard responsiveness.
Milestone 5 — Public Website Redesign (15 tasks)
- [ ] WEB-01 — Redesign homepage.
- [ ] WEB-02 — Improve navigation and hero section.
- [ ] WEB-03 — Improve company introduction section.
- [ ] WEB-04 — Redesign calibration service sections.
- [ ] WEB-05 — Create individual service landing pages.
- [ ] WEB-06 — Verify and update NABL accreditation documents.
- [ ] WEB-07 — Improve certificate gallery.
- [ ] WEB-08 — Improve instrument catalogue.
- [ ] WEB-09 — Improve product presentation.
- [ ] WEB-10 — Add actual laboratory photographs.
- [ ] WEB-11 — Improve company credentials section.
- [ ] WEB-12 — Improve contact section.
- [ ] WEB-13 — Add FAQ section.
- [ ] WEB-14 — Add downloadable company profile.
- [ ] WEB-15 — Improve footer and website navigation.
Milestone 6 — Customer Enquiry System (10 tasks)
- [ ] ENQ-01 — Improve contact form.
- [ ] ENQ-02 — Implement advanced instrument enquiry fields.
- [ ] ENQ-03 — Implement form validation.
- [ ] ENQ-04 — Implement attachment uploads.
- [ ] ENQ-05 — Store enquiries as individual database records.
- [ ] ENQ-06 — Generate unique enquiry reference numbers.
- [ ] ENQ-07 — Implement reliable email notifications.
- [ ] ENQ-08 — Implement enquiry status management.
- [ ] ENQ-09 — Integrate WhatsApp enquiry functionality.
- [ ] ENQ-10 — Integrate Google Maps and click-to-call.
Milestone 7 — UI/UX & Responsive Design (9 tasks)
- [ ] UI-01 — Establish consistent design system.
- [ ] UI-02 — Improve typography and spacing.
- [ ] UI-03 — Improve cards, buttons and tables.
- [ ] UI-04 — Improve loading and empty states.
- [ ] UI-05 — Implement consistent success/error feedback.
- [ ] UI-06 — Improve mobile layouts.
- [ ] UI-07 — Improve tablet layouts.
- [ ] UI-08 — Improve accessibility and keyboard navigation.
- [ ] UI-09 — Implement consistent interactions and animations.
Milestone 8 — Performance & SEO (10 tasks)
- [ ] SEO-01 — Optimize website images.
- [ ] SEO-02 — Implement lazy loading.
- [ ] SEO-03 — Optimize CSS and JavaScript.
- [ ] SEO-04 — Improve page loading performance.
- [ ] SEO-05 — Implement SEO titles and descriptions.
- [ ] SEO-06 — Implement canonical URLs and Open Graph.
- [ ] SEO-07 — Generate sitemap.xml.
- [ ] SEO-08 — Configure robots.txt.
- [ ] SEO-09 — Implement structured data.
- [ ] SEO-10 — Configure Google Search Console and analytics.
Milestone 9 — Domain & Deployment (7 tasks)
- [ ] DEP-01 — Obtain client domain access.
- [ ] DEP-02 — Configure DNS records.
- [ ] DEP-03 — Connect custom domain to hosting.
- [ ] DEP-04 — Configure HTTPS and SSL.
- [ ] DEP-05 — Configure www/non-www redirects.
- [ ] DEP-06 — Verify public and portal deployment.
- [ ] DEP-07 — Implement deployment rollback procedure.
Milestone 10 — Testing & Final Delivery (12 tasks)
- [ ] QA-01 — Test authentication and authorization.
- [ ] QA-02 — Test database access restrictions.
- [ ] QA-03 — Test attendance workflows.
- [ ] QA-04 — Test QM approval workflows.
- [ ] QA-05 — Test notifications and due dates.
- [ ] QA-06 — Test enquiry submission and email delivery.
- [ ] QA-07 — Test desktop compatibility.
- [ ] QA-08 — Test mobile and tablet responsiveness.
- [ ] QA-09 — Perform security testing.
- [ ] QA-10 — Perform performance testing.
- [ ] QA-11 — Perform SEO and accessibility testing.
- [ ] QA-12 — Complete production deployment and client handover.`;
