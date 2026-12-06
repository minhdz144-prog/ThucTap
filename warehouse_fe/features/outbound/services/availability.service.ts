import { apiClient, type ApiReadScope } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api';
import type { AvailabilityQuery, OutboundAvailability } from '../types/availability.types';

export const availabilityService = {
  async get(query: AvailabilityQuery, scope: ApiReadScope) {
    return (
      await apiClient.read<ApiResponse<OutboundAvailability>>(
        '/outbound/availability',
        { ...query },
        scope
      )
    ).data;
  },
};
