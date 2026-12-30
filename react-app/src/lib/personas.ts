// Role groups (personas) and how job titles are sorted into them.
export type Persona = { name: string; titles: string[] };
export type Pre = { n: string; r: RegExp[] };

export const PERSONAS_DEFAULT: Persona[] = [
  {
    name: "Company Leadership",
    titles: [
      "Founder",
      "Co-founder",
      "Owner",
      "Partner",
      "Managing Partner",
      "Chairman",
      "MD",
      "Joint MD",
      "Executive Director",
      "CEO",
      "Managing Director",
      "President",
      "Proprietor",
    ],
  },
  {
    name: "Design & Architecture",
    titles: [
      "Chief Design Officer",
      "Design Director",
      "Head of Design",
      "Head of Architecture",
      "Principal Architect",
      "Chief Architect",
      "Design Manager",
    ],
  },
  {
    name: "Projects & Development",
    titles: [
      "Chief Development Officer",
      "Projects Director",
      "Head of Projects",
      "Head of Development",
      "Project Director",
      "Development Manager",
    ],
  },
  {
    name: "Engineering & Technical",
    titles: [
      "CTO",
      "Technical Director",
      "Head of Engineering",
      "Head of Technical Services",
      "Chief Engineer",
      "Engineering Manager",
    ],
  },
  {
    name: "Sustainability & Green Buildings",
    titles: [
      "Chief Sustainability Officer",
      "Sustainability Director",
      "Head of Sustainability",
      "Sustainability Manager",
      "Green Building Lead",
      "Building Performance Lead",
    ],
  },
  {
    name: "ESG",
    titles: [
      "Head of ESG",
      "ESG Director",
      "ESG Manager",
      "ESG and Sustainability Lead",
      "Responsible Business Head",
    ],
  },
  {
    name: "Digital Design & Technology",
    titles: [
      "Head of BIM",
      "BIM Manager",
      "Digital Design Head",
      "Design Technology Lead",
      "Digital Transformation Head",
      "Innovation Head",
    ],
  },
  {
    name: "MEP & Building Services",
    titles: [
      "MEP Director",
      "Head of MEP",
      "MEP Manager",
      "Building Services Head",
    ],
  },
  {
    name: "Procurement & Commercial",
    titles: [
      "Chief Procurement Officer",
      "Procurement Head",
      "Purchase Head",
      "Contracts Head",
      "Commercial Director",
      "Vendor Development Head",
    ],
  },
  {
    name: "Operations",
    titles: [
      "COO",
      "Operations Director",
      "Head of Operations",
      "Business Unit Head",
      "Regional Head",
    ],
  },
];

export function compilePers(pers: Persona[]): { cats: string[]; pre: Pre[] } {
  return {
    cats: pers.map((p) => p.name).concat("Other"),
    pre: pers.map((p) => ({
      n: p.name,
      r: p.titles
        .map((t) => t.trim().toLowerCase().split(/[^a-z0-9]+/).filter(Boolean))
        .filter((a) => a.length)
        .map((a) => new RegExp("(^|[^a-z0-9])" + a.join("[^a-z0-9]+") + "($|[^a-z0-9])")),
    })),
  };
}
