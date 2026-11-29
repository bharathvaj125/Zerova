// Display names only. The server's sample data and a few of its messages still say "company". Renaming them there would
// redeploy the backend and wipe the requests saved on the live site, so the words are changed as they are read.
export const wording = (text: string) => text
  .replace(/Demo Company (?=[A-Z]\b)/g, "Demo Investor ")
  .replace(/A company account with that name already exists/g, "An account with that organisation name already exists");
