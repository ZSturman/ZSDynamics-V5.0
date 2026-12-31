// ===== Reusable primitives =====
export interface ContentBlock {
  label: string
  content: string | string[]
}

export interface TagGroup {
  category?: string
  items: string[]
}

export interface TimelineItem {
  title: string
  subtitle: string
  period?: string
  description?: string
  details?: string[]
  engagement?: string                // e.g. "Contract", "Client project"
  technologies?: string[]
  projectSlug?: string               // related portfolio project
}

// ===== Section models =====

// 1) Story/history and motivations
export interface StorySection {
  about: ContentBlock[]              // long-form narrative blocks
  timeline?: TimelineItem[]          // optional life/community milestones
}

// 2) Resume-like experience + download link
export interface ExperienceSection {
  roles: TimelineItem[]              // client, contract and team software work
  independentWork: TimelineItem[]    // self-directed; never employment or client work
  resumeUrl: string                  // downloadable PDF
}

// 3) Skills with specifics + education + certifications
export interface SkillsSection {
  tagGroups: TagGroup[]              // high-level skill categories
  specifics?: Record<string, string[]> // deeper per-area bullets
  education: TimelineItem[]          // schools, programs, degrees
  certifications: { name: string; issuer?: string; year?: string }[]
}

// 4) Perspectives/opinions, freely extensible
export interface PerspectivesSection {
  entries: {
    title: string
    summary?: string
    body: string
    topics?: string[]
    updatedAt?: string               // ISO date string
  }[]
}

// ===== Portfolio root =====
export interface Portfolio {
  story: StorySection
  experience: ExperienceSection
  skills: SkillsSection
  perspectives: PerspectivesSection
}

// ===== Your data migrated =====
export const portfolioData: Portfolio = {
  story: {
    about: [
      {
        label: "Quick Summary",
        content:
          "Originally trained in the entertainment industry, I pivoted to software engineering by teaching myself through building projects I'd want to use. My background in film and storytelling gives me a different lens on design and flow: what connects one moment to the next, what holds attention, what breaks it."
      },
      {
        label: "Interests & Hobbies",
        content: [
          "Film & storytelling",
          "3D animation & modeling",
          "Physics & Quantum Mechanics",
          "Data visualization"
        ]
      }
    ],
    timeline: [
      {
        title: "Denver Dumb Friends League",
        subtitle: "Volunteer",
        description: "Supporting animal welfare and rescue operations"
      },
      {
        title: "Big Cat Rescue",
        subtitle: "Supporter",
        description: "Contributing to wildlife conservation efforts"
      },
      {
        title: "Cocoa Beach Cleanup",
        subtitle: "Participant",
        description: "Regular beach cleanup and environmental conservation"
      }
    ]
  },

experience: {
  // Keep this in step with the public résumé PDF. Do not upgrade a client
  // project, contract, collaboration or independent work to employment.
  // The site covers portfolio work only; other employment is left out on purpose
  // (owner decision, December 31, 2026). Every role here links to a project.
  // Lost & Hound: project partner. The Wolf Project: volunteer. Claim no Lost & Hound coding.
  // Changes here need approval: see docs/setup/professional-approval.md.
  roles: [
    {
      title: "Volunteer Software Engineer, Web Platform",
      subtitle: "The Wolf Project — Remote",
      period: "2026 – Present",
      engagement: "Volunteer",
      projectSlug: "the-wolf-project",
      technologies: ["Next.js", "React", "TypeScript", "Firebase Auth", "Firestore"],
      details: [
        "Build a case-funding platform for a nonprofit emergency vet-care program: public case pages, an application workflow, an admin review queue, and a private family portal.",
        "Write unit, integration, end-to-end, and accessibility tests. The platform currently runs as a public demonstration with sample data.",
      ],
    },
    {
      title: "Full-Stack Software Engineer",
      subtitle: "Production Scheduling Desktop App",
      period: "Dec 2024 – Jul 2025",
      engagement: "Client project",
      projectSlug: "google-sheets-production-schedule-desktop-app",
      technologies: ["React", "Tauri", "Rust", "Next.js", "Redux", "Firebase", "Google Sheets"],
      details: [
        "Built a cross-platform desktop scheduling app with React, Tauri, and Rust, then a web version with Next.js and Firebase, using Google Sheets as the system of record.",
        "Implemented role-based permissions, synchronized state, timeline and table views, input validation, and error handling.",
      ],
    },
    {
      title: "Full-Stack Software Engineer",
      subtitle: "TowardBetter.me — Remote",
      period: "Oct 2024 – Feb 2025",
      engagement: "Contract",
      projectSlug: "towardbetterme-announcement-page",
      technologies: ["React", "Next.js", "Firebase Firestore"],
      details: [
        "Built an interactive product prototype with React, Next.js, and Firestore, and a public announcement site with form handling and client-side validation.",
        "Translated early-stage product goals into deployable web architecture, structured data models, and maintainable implementation plans.",
      ],
    },
    {
      title: "Project Partner",
      subtitle: "Lost & Hound",
      period: "2024",
      engagement: "Partner to a University of Melbourne student team",
      projectSlug: "lost-and-hound",
      details: [
        "Proposed a mobile app for reuniting lost pets with their owners, and wrote the project brief.",
        "Worked with the student software team that built the app.",
      ],
    },
  ],
  independentWork: [
    {
      title: "Released applications",
      subtitle: "App Store, Mac and open-source releases",
      period: "Ongoing",
      engagement: "Independent",
      technologies: ["Swift", "SwiftUI", "WidgetKit", "Python"],
      details: [
        "Designed, built and released 10 free iPhone and iPad apps on the App Store, including Better Workspace, Recallable and Top Note.",
        "Release signed, notarized Mac apps, and open-source tools through GitHub, Homebrew and PyPI.",
      ],
    },
    {
      title: "Personal projects",
      subtitle: "Hardware, AI and research prototypes",
      period: "Ongoing",
      engagement: "Independent",
      projectSlug: "hue-light-control",
      technologies: ["Python", "Swift", "Core ML", "TypeScript", "ESP32"],
      details: [
        "Built an ESP32 controller with a rotary encoder and OLED display for Philips Hue lights, with browser-installable firmware.",
        "ChewSense: built Swift capture and review apps and a Python training and evaluation pipeline for experimental chewing detection from AirPods motion, evaluated on held-out recording sessions.",
        "Grounded Memory: built an iPhone learner that recognizes objects on-device with Core ML and asks when it is unsure, with matching Python, Swift, and TypeScript versions tested against one shared fixture.",
      ],
    },
  ],
  resumeUrl: "/Zachary Sturman Resume.pdf"
},

  skills: {
tagGroups: [
  { category: "Languages", items: ["Python", "TypeScript", "JavaScript", "SQL", "Swift", "Rust"] },
  { category: "Frontend & apps", items: ["React", "Next.js", "React Native", "Tailwind CSS", "SwiftUI", "Redux", "XState"] },
  { category: "Backend & cloud", items: ["FastAPI", "REST APIs", "Firebase Auth", "Firestore", "PostgreSQL", "Redis", "Docker", "GitHub Actions"] },
  { category: "AI, data & testing", items: ["PyTorch", "scikit-learn", "Pandas", "NumPy", "OpenCV", "Pytest", "Playwright", "Cypress", "Postman"] },
  { category: "Hardware", items: ["ESP32", "PlatformIO", "Raspberry Pi", "I2C sensors & displays", "3D printing"] },
],
    education: [
      {
        title: "Mathematics coursework (in progress)",
        subtitle: "Seattle Central College",
        period: "Current",
        description: "Building the math foundation for a longer-term interest in physics and scientific computing.",
      },
      {
        title: "Bachelor of Science in Film",
        subtitle: "Full Sail University",
        period: "2014"
      }
    ],
    certifications: [
      { name: "Google Data Analytics Certificate", issuer: "Google", year: "2022" }
    ]
  },

  perspectives: {
    entries: []
  }
}
// ===== Professional presentation =====
// Single source for the homepage introduction, About and Résumé pages. Facts come from the public résumé, published project records, and
// the owner's own brief; open questions are listed in docs/CONTENT_REVIEW.md.

export const profile = {
  name: "Zachary Sturman",
  intro:
    "I build software and connected systems, from Python automation and native Apple apps to infrastructure tools and ESP32 prototypes.",
  background:
    "My background combines software development, data analytics, and media production. I'm studying mathematics at Seattle Central College and working toward a deeper understanding of physics and engineering.",
  location: "Based near Seattle, Washington",
  opportunities: "Open to on-site, hybrid, remote, and contract opportunities.",
  email: "zasturman@gmail.com",
  resumeUrl: portfolioData.experience.resumeUrl,
  resumeFileName: "Zachary Sturman Resume.pdf",
} as const

export interface ProseSection {
  heading: string
  paragraphs: string[]
  links?: { label: string; href: string }[]
}

export const aboutSections: ProseSection[] = [
  {
    heading: "Background",
    paragraphs: [
      "I came to software from media. I earned a Bachelor of Science in Film from Full Sail University, then taught myself to program by building things I wanted to use. That background still shapes how I build: I pay attention to what connects one moment to the next, what holds attention, and what quietly breaks someone's trust in a tool.",
      "Since then I've built contract and client web applications, volunteered as a developer for The Wolf Project, and released my own apps and tools.",
    ],
    links: [{ label: "Résumé", href: "/resume" }],
  },
  {
    heading: "What I build now",
    paragraphs: [
      "Python automation that keeps systems in sync, native Apple apps built with SwiftUI and tested on real devices, small AI and data experiments, and personal electronics projects such as an ESP32 controller for my room lights.",
    ],
    links: [{ label: "Projects", href: "/projects" }],
  },
  {
    heading: "What I'm studying",
    paragraphs: [
      "I'm taking mathematics courses at Seattle Central College. The longer-term goal is physics and scientific computing. Projects like Mass and Time are where I practice that on my own terms.",
    ],
    links: [{ label: "Mass and Time", href: "/projects/mass-and-time" }],
  },
]

/** Equipment and methods the owner has personally used (owner-provided). */
export const hardwareCapabilities: TagGroup[] = [
  { category: "Boards & platforms", items: ["ESP32", "Raspberry Pi 5", "PlatformIO", "Linux services"] },
  { category: "Bench & fabrication", items: ["Breadboard prototyping", "Soldering", "Multimeter", "Oscilloscope", "3D printing"] },
  { category: "Inputs & outputs", items: ["Sensors", "Cameras", "Rotary encoders", "I2C OLED displays"] },
]
