import { API_BASE, fetchJsonGet } from '@/shared/api';
import type { MenuItem } from '../model';

export function fetchMenu(signal?: AbortSignal): Promise<MenuItem[]> {
  return fetchJsonGet<MenuItem>(`${API_BASE}/menu`, 'меню таверны', { signal });
}
