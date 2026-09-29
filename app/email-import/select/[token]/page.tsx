import SelectionClient from './SelectionClient';

export default async function ImportAccountSelectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ accountId?: string }>;
}) {
  const [{ token }, { accountId }] = await Promise.all([params, searchParams]);
  return <SelectionClient token={token} initialAccountId={accountId} />;
}
