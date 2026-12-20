import { apiClient } from './client';
import { ApiEnvelope, CustomerProfile } from '../types/api';

export const customerApi = {
  async register(payload: {
    name: string;
    mobile: string;
    email: string;
  }): Promise<ApiEnvelope<CustomerProfile>> {
    const res = await apiClient.post<ApiEnvelope<CustomerProfile>>('/customer/register', payload);
    return res.data;
  },

  async getProfile(): Promise<ApiEnvelope<CustomerProfile>> {
    const res = await apiClient.get<ApiEnvelope<CustomerProfile>>('/customer/profile');
    return res.data;
  },
};
