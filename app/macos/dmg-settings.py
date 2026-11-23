# The look of Myolica.dmg, the release download, for dmgbuild (scripts/build-dmg.ts): a white window with Myolica on
# the left and Applications on the right, to drag one onto the other. dmgbuild writes Finder's view file itself, so
# no Finder is needed (a build server has none). Positions are the icons' centres, in points from the top left.

app = defines["app"]  # noqa: F821 (given by dmgbuild)

format = "UDZO"  # compressed, read-only
filesystem = "HFS+"
files = [app]
symlinks = {"Applications": "/Applications"}
hide_extension = ["Myolica.app"]

window_rect = ((200, 200), (540, 400))
background = "#ffffff"
default_view = "icon-view"
icon_size = 128
text_size = 13
icon_locations = {"Myolica.app": (140, 130), "Applications": (400, 130)}
arrange_by = None
show_icon_preview = False

show_toolbar = False
show_tab_view = False
show_pathbar = False
show_status_bar = False
show_sidebar = False
