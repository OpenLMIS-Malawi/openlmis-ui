# Jira access

FM issues live on `openlmis.atlassian.net`. For another project, use the Jira site
for that project. A local change with enough requirements in its plan, source or
conversation can proceed from that evidence.

Honor user or environment delegation settings before opening Jira. When the FM or
DFQT Opus preference applies, delegate Jira work to Claude Opus 5.5 with Low
reasoning effort. That provider has access to both Jira instances. In T3 Code, call
`orchestrator_capabilities` to discover current provider and model identifiers, then
use `delegate_task` with that provider, model and effort. In other runtimes use their
equivalent capability when it can meet the preference. If the required delegation
is unavailable, report the Jira evidence still needed and use any supplied material.
If no delegation preference applies, use the runtime's available Atlassian connection.

Give the Jira reader the project and issue keys, exact fields and requested
operation. A planning or status request authorizes reads. For closeout, use only
the write actions explicitly authorized for the verified issue. Keep credentials
in the connection.
