import "server-only";
import type { Adapter, AdapterUser } from "next-auth/adapters";
import { db, type User } from "@/db/client";

const toAdapterUser = (user: User): AdapterUser => ({
  id: user.id,
  name: user.name,
  email: user.email,
  emailVerified: user.emailVerified,
  image: user.image,
});

/**
 * The parts of the adapter contract used with JWT sessions.
 * Provider access tokens are not stored: the product only needs to know who signed in.
 */
export const adapter: Adapter = {
  async createUser({ name, email, emailVerified, image }) {
    return toAdapterUser(await db.user.create({ data: { name, email: email.toLowerCase(), emailVerified, image } }));
  },
  async getUser(id) {
    const user = await db.user.findUnique({ where: { id } });
    return user && toAdapterUser(user);
  },
  async getUserByEmail(email) {
    const user = await db.user.findUnique({ where: { email: email.toLowerCase() } });
    return user && toAdapterUser(user);
  },
  async getUserByAccount({ provider, providerAccountId }) {
    const account = await db.account.findUnique({
      where: { provider_providerAccountId: { provider, providerAccountId } },
      include: { user: true },
    });
    return account && toAdapterUser(account.user);
  },
  async updateUser({ id, name, image, emailVerified }) {
    return toAdapterUser(await db.user.update({ where: { id }, data: { name, image, emailVerified } }));
  },
  async linkAccount({ userId, type, provider, providerAccountId }) {
    await db.account.create({ data: { userId, type, provider, providerAccountId } });
  },
};
