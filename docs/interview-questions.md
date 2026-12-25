# Interview questions

Short answers you can say out loud. Practise them in your own words, because memorised sentences sound
memorised. The ones most likely to come up are marked ★.

## The project

**1. ★ What is Splits, in 30 seconds?**
It's a web app for sharing expenses with friends. You record who paid, and it shows who owes whom and
suggests payments to settle up. The features are simple on purpose. I put the effort into getting the
money exactly right, even when people tap twice or edit at the same time.

**2. ★ What was the hardest part?**
Changes that happen at the same moment. One double tap, two people editing, and two people recording the
same payment look similar, but each needs its own protection.

**3. ★ Tell me about a problem you found and fixed.**
I measured how long balances take to work out. A group got slower because of other groups' data: the
database was reading every split on the site. I added an index and a filter. For a group with 1,000
expenses, in a database with 1.1 million splits, it went from 64 to 11 milliseconds.

**4. How did you use AI on this project?**
I built it with Claude Code. It wrote the code. I approved a plan before each part, made the decisions,
checked the results on the live site and learned how each part works. Ask me about any of it.

**5. What would you do differently, or next?**
When two people edit an expense, the second has to type their change again. I'd keep what they typed and
show both versions. I'd also let people leave a group.

## Money

**6. ★ Why store money as whole paise?**
Computers can't store most decimals exactly: 0.1 + 0.2 isn't quite 0.3. Whole numbers are exact, so ₹12.50
is stored as 1250. I only turn it into rupees to show it.

**7. ★ What happens when you split ₹100 between three people?**
Each gets ₹33.33, which leaves one paisa. That paisa goes to one person, so the parts add up to exactly
₹100. The method is called largest remainder: leftover paise go to whoever lost the most in rounding.

**8. Who gets the extra paisa when everyone lost the same?**
The person with the lowest user ID. It has to be a fixed rule, so the same split always gives the same
result. The downside is that the same person tends to pay it, but it's at most one paisa per expense.

**9. What happens if percentages add up to 99.99%?**
The form shows how much is left and won't save. I don't adjust it quietly, because that would charge
someone more than they typed.

**10. What happens if someone types "1,50"?**
It's refused. It could mean ₹1.50 or ₹150, and a wrong guess about money is worse than an error.

**11. Do whole numbers ever stop being exact in JavaScript?**
Yes, above about 9,007 trillion. I limit amounts to ₹10 crore, and use BigInt where the split multiplies
two large numbers.

## Doing things twice, or at the same time

**12. ★ What happens if I double-tap "Save"?**
One expense is saved. Each form makes a random idempotency key. The second request has the same key, so
the server returns the expense it already saved.

**13. ★ What happens if my internet drops just after I press "Save"?**
You see an error, but it may have been saved. Press Save again: it sends the same key, so you get either
the first save or a new one, never both.

**14. What if the same key comes with different details?**
It's refused with a message. Saying "saved" would be a lie, because the new details weren't.

**15. ★ What happens if two people edit the same expense?**
The first save wins. Each edit says which version it started from. The first save makes it version 2, so
the second, which started from version 1, is refused. That person sees the latest version. This is called
optimistic locking.

**16. Why not lock the expense while someone is editing it?**
They might close their laptop and leave it locked. Clashes are rare, so it's better to let everyone edit
and check when they save.

**17. ★ What happens if two people record the same ₹500 payment?**
One is saved. The keys are different, because the forms are different. Saves in one group take turns, so
the second one works out the balances again, sees that nothing is owed, and is refused.

**18. ★ What's the difference between those three protections?**
The key stops the same request being saved twice. The version stops two edits overwriting each other. The
debt check stops paying more than is owed.

**19. You lock the group and check the version. Why both?**
The lock puts saves that arrive together in order. It lasts milliseconds. The version covers the minutes
between opening the form and saving.

**20. Does locking the group make the site slow?**
Only changes in the same group wait for each other, and only for a moment. Reading never waits.

**21. What happens if the server crashes halfway through saving?**
Nothing is saved. The expense, its splits and the log row are in one transaction, so it's all or nothing.

## Balances and settling up

**22. ★ Why work out balances every time instead of storing them?**
A stored balance is a second copy that can disagree with the expenses. Worked out each time, it's always
right. It takes about 11 milliseconds for 1,000 expenses.

**23. When would you store them?**
If groups became huge and I had measured that it was too slow. At 10,000 expenses it takes about 59
milliseconds, so I'm not close.

**24. ★ How does settling up work?**
The person who owes the most pays the person who is owed the most. At least one of them is then finished.
Repeat until everyone is at zero.

**25. ★ Does it always find the fewest payments?**
No. It never needs more than one fewer than the number of people, but sometimes one less would do. Finding
the true minimum is NP-hard, which means it gets very slow as groups grow.

**26. How fast is it?**
O(n log n), because I use two heaps to find the largest debtor and creditor. For 10 people it takes under
a tenth of a millisecond.

**27. How do you know balances are right?**
They must always add up to zero, because every rupee owed is owed to someone. The code stops with an error
if they don't, and random tests check it 1,000 times on every run.

## Security

**28. ★ What happens if I call your "delete expense" action directly, without the website?**
The action checks for itself: signed in, and in the group. If not, nothing happens. Hiding a button isn't
security.

**29. ★ How do you know every action has that check?**
A test calls each one as an outsider and checks that the database didn't change. It also compares its list
with the actions in the code, so a forgotten one fails the test.

**30. What happens if I change the group ID in the address?**
You get a 404, the same as for a group that doesn't exist. A 403 would tell you the group is real.

**31. What if I use my own group's ID with someone else's expense ID?**
It finds nothing. Expenses are always looked up by both IDs together.

**32. Why does the server work out the split again?**
Anyone can send any numbers to the server. The browser's calculation is only for show.

**33. JWT sessions don't need the database. Why do you still look the user up?**
The cookie only proves who someone was when they signed in. The lookup means a deleted user, or an expired
demo, is out straight away.

**34. What happens if someone sends hundreds of changes?**
After 30 in a minute they're told to wait. The count is in Postgres, because Vercel runs several copies of
the app and they don't share memory.

**35. What happens if an invite link leaks?**
Someone could join until it expires after 7 days, or until a member replaces it, which stops the old link
immediately.

**36. Why does an invite link show a "Join" button?**
Chat apps open links by themselves to make previews. Opening a page should never change anything.

**37. What happens if your live `AUTH_SECRET` leaks?**
Anyone could make a cookie for any user whose ID they knew. I'd replace it straight away, which signs
everyone out. That's why it's never in git, and why previews use a different one.

## Data

**38. ★ What happens when you delete an expense?**
It's only marked as deleted, so "Undo" is simple: remove the mark. The balances are right again because
they're worked out from the expenses that aren't deleted.

**39. When do you really delete data?**
Only for demos that are over 24 hours old, and only groups where every member is a demo user. Demo users
can't join real groups, so real data can't be caught in it.

**40. ★ What does an index do, and what did yours fix?**
It's like the index of a book: the database jumps to the right rows instead of reading them all. Mine finds
one group's splits without reading everyone else's. The cost is some space, and slightly slower saves.

**41. Your index alone didn't fix it. Why?**
The query filtered the expenses by group, but not the splits. Postgres couldn't tell that the new index
would help until I filtered the splits by group too. The result is the same.

**42. How do you change the database safely?**
With migrations: small, numbered SQL files that are never edited once used. I run them on the live database
before pushing the code that needs them.

**43. What happens if you push before running the migration?**
The new code asks for something that isn't there. Depending on the change, that breaks one feature or the
whole site. GitHub checks that a migration exists, but not that I ran it.

**44. Why is there a rule in the database if the code already checks?**
Code can have bugs, and there can be more than one way in. The database is the last line of defence.

## Tests and deployment

**45. ★ What is a property-based test?**
Instead of checking one example, it checks a rule, such as "the parts always add up to the total", against
random amounts. I have 19 rules and 1,000 random cases for each.

**46. How do you know your tests work?**
I broke the code on purpose and checked that they failed. That caught a real problem: some random tests
were passing without checking anything, because a missing `await` hid the failures. A lint rule now stops
that.

**47. Why only one browser test?**
It checks that everything works together. Browser tests are slower and break more easily, so the small
cases are in the faster tests.

**48. ★ What happens when you push code?**
GitHub runs three jobs: code checks, database tests, and a build with the browser test. Vercel deploys main
by itself. A red check warns me but doesn't stop the deploy, because I work alone. In a team I'd make it
stop.

**49. Why do preview sites have their own database?**
A preview runs code that nobody has approved. A bug in it must not touch real data.

**50. What happens if the database goes down?**
Visitors see a page saying that it didn't load and that saved data is safe, with a "Try again" button. The
health page shows "Not connected".

**51. What would break first with 100,000 users?**
I haven't measured that, so I'd measure first. My guess is database connections. After that I'd look at the
home page, which works out balances for all your groups at once.
