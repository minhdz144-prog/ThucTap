export interface ReadService<TId, TQuery, TListResult, TDetailResult> {
  findAll(query: TQuery): Promise<TListResult>;
  findOne(id: TId): Promise<TDetailResult>;
}

export interface CreateService<TInput, TResult, TContext = void> {
  create(input: TInput, context: TContext): Promise<TResult>;
}

export interface UpdateService<TId, TInput, TResult, TContext = void> {
  update(id: TId, input: TInput, context: TContext): Promise<TResult>;
}

export interface RemoveService<TId, TResult = boolean, TContext = void> {
  remove(id: TId, context: TContext): Promise<TResult>;
}
