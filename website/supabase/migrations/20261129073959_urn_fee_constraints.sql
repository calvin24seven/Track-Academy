create extension if not exists btree_gist with schema extensions;
alter table urn.fee_schedule add constraint urn_fee_no_overlap
  exclude using gist (age_category with =, daterange(valid_from,valid_to,'[]') with &&);
