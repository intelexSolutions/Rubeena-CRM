export interface CardVariant {
  id: string;
  cardId: string;
  imageUrl: string;
  variantIndex?: number;
}

export interface CardItem {
  id: string;
  title: string;
  category: "Architecture" | "Nature" | "Landscape" | "Other";
  imageUrl: string;
  description: string;
  createdAt: string;
  isUserUploaded?: boolean;
  articleNumber?: string;
  price?: string;
  variants?: CardVariant[];
}

export interface User {
  name: string;
  avatarUrl?: string;
  picture?: string;
  email?: string;
  isAdmin?: boolean;
  isMaintainer?: boolean;
}

export interface AllowedUser {
  email: string;
  isAdmin: boolean;
  isMaintainer: boolean;
  addedBy?: string;
  createdAt: string;
}

export type ViewName = "login" | "home" | "search" | "upload" | "gallery" | "admin";
