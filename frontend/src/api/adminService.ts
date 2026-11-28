import { apiClient } from './client';
import { CreateAdminPayload } from '../types';

export interface AdminResponse {
  id: number;
  name: string;
}

export const adminService = {
  // POST /admin (Admin only)
  createAdmin: async (payload: CreateAdminPayload): Promise<AdminResponse> => {
    const response = await apiClient.post<AdminResponse>('/admin', payload);
    return response.data;
  },
};
