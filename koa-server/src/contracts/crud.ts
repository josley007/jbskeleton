/** JSON on the wire, after the admin request interceptor unwraps data. */
export interface Page<T> {
  items: T[];
  currentPage: number;
  pageSize: number;
  totalNum: number;
  isMore: 0 | 1;
}

export interface PageQuery<SortKey extends string> {
  currentPage?: number;
  pageSize?: number;
  orderProp?: SortKey;
  orderAsc?: boolean;
}

export interface CrudRecord {
  _id: string;
  createdAt: string;
  updatedAt: string;
}

export interface DeleteResult {
  deletedCount: number;
}
