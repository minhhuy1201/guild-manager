import { create } from "zustand";

interface BondViewState {
  /** "Ẩn Nhất Tuyến Khiên": every Bond mark off. Not persisted, so a reload shows them again */
  isHidden: boolean;
  /** Member whose card the mouse rests on */
  hoveredId: string | null;
  toggleHidden: () => void;
  setHoveredId: (id: string | null) => void;
}

/** How the Bond marks are looked at. A store, so the choice outlives a change of day or match. */
export const useBondViewStore = create<BondViewState>((set) => ({
  isHidden: false,
  hoveredId: null,
  toggleHidden: () => set((state) => ({ isHidden: !state.isHidden })),
  setHoveredId: (hoveredId) => set({ hoveredId }),
}));
