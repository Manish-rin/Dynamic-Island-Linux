"""Read a snapshot of this user's local CUPS jobs. No document names."""
import json
import os
import pwd
import sys


def snapshot(connection, since):
    jobs = connection.getJobs(
        which_jobs='all', my_jobs=True,
        requested_attributes=['job-id', 'job-state', 'job-state-reasons',
                              'time-at-creation', 'time-at-completed'])
    results = []
    for number, attrs in jobs.items():
        state = attrs.get('job-state', 0)
        finished = attrs.get('time-at-completed') or 0
        if state >= 7 and finished < since:
            continue
        reasons = attrs.get('job-state-reasons', [])
        if state == 9 and 'job-completed-with-errors' in reasons:
            state = 8
        results.append([number, state, attrs.get('time-at-creation') or 0])
    return results


if __name__ == '__main__':
    import cups
    cups.setUser(pwd.getpwuid(os.getuid()).pw_name)
    cups.setPasswordCB(lambda prompt: '')
    print(json.dumps(snapshot(cups.Connection(host='/run/cups/cups.sock'), int(sys.argv[1]))))
