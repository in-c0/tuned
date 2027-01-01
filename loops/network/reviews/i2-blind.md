# Iteration 2, one blind comparison (9237633 against dac36d1 and after, new first)
New one better, 7 against 5, provisional: this machine's daily page limit stopped the reviewer from publishing in the new one. Files of the new version changed once while it was being used.
Decided by: "Follow others" opens in place, somebody's choices arrive labelled, Publish explains itself.
Found: "Bring them here" on the first screen did nothing. Cause: the builder's merge in #172 preferred its own lines and dropped the click handlers and styles of #170. Live from about
01:30 to the release of the repair. Restored by a three-way merge; a unit test now fails when a button is drawn with nothing to answer it.
