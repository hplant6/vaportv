# The Terminal

A command line on the TV, for fixing things from the sofa without switching to Desktop Mode. It's the box's own shell (the same as Konsole's), so anything you'd type there works here.

## Opening it

**Terminal** is a tile in the **Apps** tab. Pick it and press **A**. On a keyboard or a remote, **F11** opens it from anywhere.

## With a controller

- **X** brings up the on-screen keyboard to type a command; **Enter** runs it. When the shell is asking for a password (`sudo`, `ssh`), the keyboard opens as a password box, its text hidden until you choose **Show**.
- **A** is Enter: to run what's typed, or answer a prompt.
- **D-pad** is the arrow keys: **up** and **down** step through the commands you've run before, and they move around inside programs like `htop` or `nano`.
- **Y** is Tab, to finish a file or command name.
- **View** is **Ctrl+C**, to stop what's running.
- **Menu** opens the other keys: Ctrl+D, Ctrl+Z, Esc, Tab, Ctrl+L (clear), Ctrl+R (search what you've run), q (to quit `less`, `man` or `htop`), y, n, Space, Page Up and Page Down.
- **L1 / R1** and the **right stick** scroll back through what's been printed.
- **L2 / R2** make the text smaller and bigger.
- **B** closes the Terminal.

## The shell keeps running

Closing the Terminal doesn't stop the shell: a long command carries on, and when you open the Terminal again it's all still there, with what it printed meanwhile. To start fresh, open **Menu** and choose **End the shell**, then again when it says **Press again to end it**. If the shell ends (you typed `exit`, say), press **A** to start a new one.

## With a keyboard

A keyboard types straight into the shell, as in any terminal; every key goes to the shell, Escape and the function keys included. **Ctrl+Shift+Q** closes the Terminal, as does a remote's **Back** button.

## Be careful

The Terminal can do anything your account can, and with `sudo`, anything at all. Commands you find online can break SteamOS or delete your files: run only what you understand. A SteamOS update undoes changes to the system's own files (see [When an update breaks something](updates.md)).
