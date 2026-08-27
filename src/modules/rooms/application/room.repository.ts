export interface RoomRecord {
  readonly id: string;
  readonly name: string;
  readonly capacity: number;
  readonly active: boolean;
}

export type RoomWriteModel = Omit<RoomRecord, 'id'>;

export interface RoomRepository {
  findById(id: string): Promise<RoomRecord | null>;
  /** `includeInactive` is for the settings screen; everything else wants active only. */
  list(includeInactive?: boolean): Promise<RoomRecord[]>;
  create(data: RoomWriteModel): Promise<RoomRecord>;
  update(id: string, data: RoomWriteModel): Promise<RoomRecord>;
  /** True when at least one event references the room, which blocks hard deletion. */
  hasEvents(id: string): Promise<boolean>;
  delete(id: string): Promise<void>;
}
