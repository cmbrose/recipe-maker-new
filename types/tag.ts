export interface TagDocument {
  id: string;
  name: string;
  createdAt: Date;
}

export interface TagCatalogMarker {
  id: string;
  kind: 'initialized';
  createdAt: Date;
}
