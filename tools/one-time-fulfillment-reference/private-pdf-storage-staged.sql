-- Staging-only protected PDF store. Do not apply to production or install public access.
BEGIN;
CREATE TABLE lgu_fulfillment.private_pdf_assets (
 sku text NOT NULL,
 file_key text NOT NULL,
 filename text NOT NULL CHECK(filename ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,119}[.]pdf$'),
 pdf_bytes bytea NOT NULL CHECK(octet_length(pdf_bytes) BETWEEN 5 AND 1048576 AND substring(pdf_bytes FROM 1 FOR 5)=decode('255044462d','hex')),
 PRIMARY KEY(sku,file_key)
);
REVOKE ALL ON lgu_fulfillment.private_pdf_assets FROM PUBLIC;
CREATE FUNCTION lgu_fulfillment.read_private_pdf(buyer text, product text, asset_key text)
RETURNS TABLE(filename text,pdf_bytes bytea) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT a.filename,a.pdf_bytes FROM lgu_fulfillment.private_pdf_assets a
 WHERE a.sku=product AND a.file_key=asset_key AND EXISTS (
 SELECT 1 FROM lgu_fulfillment.orders o WHERE o.buyer_email=buyer AND o.sku=product AND o.status='granted')
$$;
REVOKE ALL ON FUNCTION lgu_fulfillment.read_private_pdf(text,text,text) FROM PUBLIC;
COMMIT;
-- Grant schema usage + function EXECUTE only to a separately reviewed server identity.
