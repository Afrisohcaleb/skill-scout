export interface ServiceCategoryPresentation {
  icon: string;
  label: string;
}

export const SERVICE_CATEGORY_PRESENTATION = {
  Electrician: { icon: "⚡", label: "Electricians" },
  Carpenter: { icon: "🪚", label: "Carpenters" },
  Plumber: { icon: "🔧", label: "Plumbers" },
  Mechanic: { icon: "🚗", label: "Mechanics" },
  Painter: { icon: "🖌️", label: "Painters" },
  Welder: { icon: "🛠️", label: "Welders" },
  Cleaner: { icon: "🧹", label: "Cleaners" },
  Tailor: { icon: "🧵", label: "Tailors" },
  "Air Conditioning Technician": { icon: "❄️", label: "AC Technicians" },
  "Mason / Bricklayer": { icon: "🧱", label: "Masons" },
  Tiler: { icon: "◻️", label: "Tilers" },
  Gardener: { icon: "🌿", label: "Gardeners" },
  Roofer: { icon: "🏠", label: "Roofers" },
  Other: { icon: "✨", label: "Other services" },
} satisfies Record<string, ServiceCategoryPresentation>;

export const SERVICE_CATEGORY_NAMES = Object.keys(
  SERVICE_CATEGORY_PRESENTATION
) as Array<keyof typeof SERVICE_CATEGORY_PRESENTATION>;

export function getServiceCategoryPresentation(name: string) {
  return (
    SERVICE_CATEGORY_PRESENTATION[
      name as keyof typeof SERVICE_CATEGORY_PRESENTATION
    ] ?? { icon: "🔨", label: name }
  );
}
