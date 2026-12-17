import { CircleQuestionMark, ImageUp, LayoutTemplate, Package, PaintBucket, Scissors, Shapes, Sparkles, Type, type LucideIcon } from 'lucide-react';
import type { InitialTool } from '@/features/product-workflow/types';
import type { StudioProfile } from '../profile/types';

export type ToolId = 'templates' | 'text' | 'uploads' | 'cutline' | 'graphics' | 'shapes' | 'background' | 'product' | 'help';

export interface ToolDefinition {
  id: ToolId;
  /** Rail and toolbar label. */
  label: string;
  /** Panel heading. */
  title: string;
  icon: LucideIcon;
  /** One line under the panel heading. */
  intro: string;
  /** Built in a later Phase 3 milestone; the panel says so instead of showing empty controls. */
  comingSoon: boolean;
}

export const TOOLS: readonly ToolDefinition[] = [
  { id: 'templates', label: 'Templates', title: 'Templates', icon: LayoutTemplate, intro: 'Start from a ready-made layout, then make it yours.', comingSoon: false },
  { id: 'text', label: 'Text', title: 'Text', icon: Type, intro: 'Add headings, names, contact details and more.', comingSoon: false },
  { id: 'uploads', label: 'Uploads', title: 'Uploads', icon: ImageUp, intro: 'Add your logo or photos from this device.', comingSoon: false },
  { id: 'cutline', label: 'Cutline', title: 'Cutline', icon: Scissors, intro: 'The line your piece is cut along, around your artwork.', comingSoon: false },
  { id: 'graphics', label: 'Graphics', title: 'Graphics', icon: Sparkles, intro: 'Icons, badges and illustrations for your design.', comingSoon: false },
  { id: 'shapes', label: 'Shapes', title: 'Shapes', icon: Shapes, intro: 'Rectangles, circles, lines, stars and arrows.', comingSoon: false },
  { id: 'background', label: 'Background', title: 'Background', icon: PaintBucket, intro: 'Colour the whole side, right to the edge.', comingSoon: false },
  { id: 'product', label: 'Product options', title: 'Product options', icon: Package, intro: 'Your product choices are saved with the design and set what is ordered.', comingSoon: false },
  { id: 'help', label: 'Help', title: 'Print tips', icon: CircleQuestionMark, intro: 'How to get a sharp, well-trimmed print.', comingSoon: false },
];

/**
 * Tools only some products have: Cutline only on products cut to their artwork's silhouette (M3).
 * Every other product's Studio is exactly as before.
 */
export function toolOffered(id: ToolId, profile: Pick<StudioProfile, 'cutline'> | null | undefined): boolean {
  return id !== 'cutline' || Boolean(profile?.cutline);
}

/** Rail order: Product options first (product-first, as the original), then the design tools; Help sits at the bottom. */
export const RAIL_TOOLS = [toolById('product'), ...TOOLS.filter((t) => t.id !== 'help' && t.id !== 'product')];

/** The rail for one product (without the tools it doesn't offer). */
export function railTools(profile: Pick<StudioProfile, 'cutline'> | null | undefined): ToolDefinition[] {
  return RAIL_TOOLS.filter((tool) => toolOffered(tool.id, profile));
}
export const HELP_TOOL = TOOLS.find((t) => t.id === 'help')!;

/** Phone bottom toolbar; everything else lives under "More". */
export const PHONE_TOOLBAR: readonly ToolId[] = ['templates', 'text', 'uploads', 'graphics'];
export const PHONE_MORE: readonly ToolId[] = ['cutline', 'shapes', 'background', 'product', 'help'];

/** Phone "More" rows for one product. */
export function phoneMoreTools(profile: Pick<StudioProfile, 'cutline'> | null | undefined): ToolId[] {
  return PHONE_MORE.filter((id) => toolOffered(id, profile));
}

export function toolById(id: ToolId): ToolDefinition {
  const tool = TOOLS.find((t) => t.id === id);
  if (!tool) throw new Error(`Unknown tool "${id}"`);
  return tool;
}

/** The registry's initial tool (as observed on the original) → this Studio's tool. */
export const TOOL_FOR_INITIAL: Record<InitialTool, ToolId> = { 'product-options': 'product', text: 'text', uploads: 'uploads' };

export function isToolId(value: string | null): value is ToolId {
  return TOOLS.some((t) => t.id === value);
}
