import type { CrudRecord, PageQuery } from './crud';

export interface __Entity__Input {
  name: string;
  status: 'active' | 'inactive';
}

export type __Entity__Update = __Entity__Input & { _id: string };
export type __Entity__Record = __Entity__Input & CrudRecord;
export type __Entity__Query = Partial<__Entity__Input> &
  PageQuery<keyof __Entity__Input | 'createdAt' | 'updatedAt'>;
