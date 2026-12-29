#!/bin/bash
# Writes the text the video's terminal scene types: the real output of two commands against the demo project.
#   BXAGENTS="bxAgents" BXAGENTS_HOME=<data home> ./terminal.sh > out/terminal.txt     (run it in the built project folder)
BX="${BXAGENTS:-bxAgents}"
run() {
	echo "\$ bxAgents $SHOWN"
	eval "$BX $(printf '%q ' "$@")" 2>&1 | grep -v -e '^Picked up' | sed 's/\x1b\[[0-9;]*m//g'
	echo
}
SHOWN="decide providers"
run decide providers
SHOWN='decide ask --question="Is this spam?" --text="Buy followers now"'
run decide ask --question="Is this spam?" --text="Buy followers now"
