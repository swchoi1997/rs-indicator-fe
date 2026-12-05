import api from './client';

export interface MenuItem {
  id: number;
  category_code: string;
  item_code: string;
  item_name: string;
  target_type: string;
  target_symbol?: string;
  route_path: string;
  display_order: number;
  is_active: boolean;
}

export interface MenuCategory {
  id: number;
  category_code: string;
  category_name: string;
  icon: string;
  display_order: number;
  is_active: boolean;
  items: MenuItem[];
}

// 사이드바와 페이지 제목이 같은 메뉴 트리를 쓰므로 한 번만 요청 (실패하면 다음 호출에서 다시 요청)
let menuTreePromise: Promise<MenuCategory[]> | null = null;

export const getMenuTree = (): Promise<MenuCategory[]> => {
  if (!menuTreePromise) {
    menuTreePromise = api
      .get<MenuCategory[]>('/menu/tree')
      .then(({ data }) => data)
      .catch((err: unknown) => {
        menuTreePromise = null;
        throw err;
      });
  }
  return menuTreePromise;
};
