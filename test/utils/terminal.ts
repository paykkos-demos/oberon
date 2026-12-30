// Tests must not depend on the terminal they are started in.
delete process.env.TERM_PROGRAM;
delete process.env.LC_TERMINAL;
