import type { User } from "$/models/User/User";

let signedInPersonId: User.Id | undefined;

/**
 * Remembers who the app shows as signed in, for code outside React such as
 * the store of local records. `useAuth` writes it together with the user it
 * returns.
 *
 * Do not read the session instead. An expired session names nobody while the
 * computer is offline, although the app still shows the person as signed in.
 */
export const SignedInPerson = {
  /** Returns the person's ID, or undefined when nobody is signed in. */
  getId: (): User.Id | undefined => {
    return signedInPersonId;
  },

  /** Records who is signed in and returns whether that is a different person. */
  setId: (id: User.Id | undefined): boolean => {
    const hasChanged = id !== signedInPersonId;
    signedInPersonId = id;
    return hasChanged;
  },
};
