import type {
  CreateEventInput,
  EventDto,
  UpdateEventInput,
} from '@shared/contracts/event.contract';
import type { CreateRoomInput, RoomDto, UpdateRoomInput } from '@shared/contracts/room.contract';
import type { ChangePasswordInput, LoginInput, UserDto } from '@shared/contracts/auth.contract';
import { api } from './client';

/**
 * The API surface, typed with the same contracts the server validates against.
 * A change to a contract breaks compilation on both sides at once.
 */
export const eventsApi = {
  list: (params: { from?: string; to?: string; roomId?: string } = {}) => {
    const query = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined) as [string, string][],
    ).toString();
    return api.get<EventDto[]>(`/api/events${query ? `?${query}` : ''}`);
  },
  create: (input: CreateEventInput) => api.post<EventDto>('/api/events', input),
  update: (id: string, input: UpdateEventInput) => api.put<EventDto>(`/api/events/${id}`, input),
  remove: (id: string) => api.delete<void>(`/api/events/${id}`),
};

export const roomsApi = {
  list: (includeInactive = false) =>
    api.get<RoomDto[]>(`/api/rooms${includeInactive ? '?includeInactive=true' : ''}`),
  create: (input: CreateRoomInput) => api.post<RoomDto>('/api/rooms', input),
  update: (id: string, input: UpdateRoomInput) => api.put<RoomDto>(`/api/rooms/${id}`, input),
  remove: (id: string) => api.delete<void>(`/api/rooms/${id}`),
};

export const authApi = {
  me: () => api.get<{ user: UserDto }>('/api/auth/me'),
  login: (input: LoginInput) => api.post<{ user: UserDto }>('/api/auth/login', input),
  logout: () => api.post<void>('/api/auth/logout'),
  changePassword: (input: ChangePasswordInput) =>
    api.post<void>('/api/auth/change-password', input),
  listUsers: () => api.get<UserDto[]>('/api/auth/users'),
};
