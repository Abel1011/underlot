"""Every constant of BRIEF.md section 4, named once.

No value here is tuned to improve a result. Each comment cites the step of the brief.
"""

# --- units and projection (section 4, opening paragraph)
FT_M = 0.3048
M_PER_DEG_LON_AT_EQUATOR = 111_320.0
M_PER_DEG_LAT = 110_574.0

# --- step 2, ink
INK_GRAY_DARK = 100            # gray below 100 is ink
INK_GRAY_MEDIUM = 170          # gray below 170 ...
INK_LOCAL_MEAN_WINDOW = 41     # ... and ...
INK_LOCAL_MEAN_DELTA = 28      # ... 28 below the local 41x41 mean
INK_DILATE = 3                 # dilated 3x3

# --- step 2, long lines
LINE_GAP_CLOSE_PX = 16         # close gaps of up to 16 px along each column (or row)
LINE_VERTICAL_MIN_FRAC_HEIGHT = 0.15     # vertical: run >= 15% of the crop height
LINE_HORIZONTAL_MIN_FRAC_BLOCK = 0.30    # horizontal: 30% of the approximate block width
LINE_HORIZONTAL_MIN_FRAC_TRACED = 0.50   # no corners: 50% of the traced block width
LINE_MERGE_COLUMNS_PX = 3      # columns 3 px or closer form one line (mean position)
LINE_MERGE_LINES_PX = 20       # lines closer than 20 px are one line, the longest kept

# --- step 2, block edges with corners
EDGE_SNAP_PX = 90              # snap to the nearest long line within 90 px
FACING_MIN_FT = 35             # facing edge: nearest long line 35 ...
FACING_MAX_FT = 95             # ... to 95 ft outward

# --- step 2, block edges without corners (Williams, spec 03)
STREET_MIN_FT = 38             # gap at least 38 ft minus 16 px
STREET_MIN_PX_SLACK = 16
STREET_TRIM_PX = 8
STREET_MAX_COLOR_FRAC = 0.03
STREET_MAX_INK_FRAC = 0.12
STREET_VERT_BAND = (0.30, 0.70)
STREET_HORIZ_MARGIN_PX = 10

# --- step 2, colors (OpenCV HSV, H 0 to 179)
BRICK = dict(h_lo=163, h_hi=9, s_min=28, v_min=120)           # H >= 163 or <= 9
WOOD = dict(h_lo=17, h_hi=34, s_min=46, v_min=150)
STONE = dict(h_lo=84, h_hi=128, s_min=14, v_min=110)
IRON = dict(s_max=14, v_lo=115, v_hi=190)

# --- step 2, yellowed paper
YELLOW_PAPER_MIN_PIXELS = 5000
YELLOW_PAPER_H = (15, 36)
YELLOW_PAPER_V_MIN = 115
YELLOW_OTSU_CLAMP = (46, 120)
WOOD_YELLOWED_V_MIN = 115

# --- step 2, cells and parts
WALL_OPEN_PX = 41
WALL_CLOSE_PX = 25
BLOCK_BORDER_PX = 5
CELL_MIN_FT2 = 40
PART_CLOSE_PX = 25
PART_OPEN_PX = 7
PART_MIN_FT2 = 40
PART_MIN_COLOR_FRAC = 0.30
PART_DILATE_PX = 5
PART_APPROX_PX = 4
STRIP_MAX_WIDTH_FT = 5
CRAYON_BRIGHTNESS_DROP = 18
ROW_PX = 40                    # outline ids: rows of 40 px
OUTLINE_SIMPLIFY_PX = 1.5

# --- step 3, strips
STRIP_MARGIN_X = 260
STRIP_MARGIN_Y = 220
STRIP_MIN_COLS = 2
STRIP_MIN_ROWS = 3
STRIP_MAX_W = 1800
STRIP_MAX_H = 1300
STRIP_OVERLAP_X = 60
STRIP_OVERLAP_Y = 40
STRIP_TICK_PX = 100
STRIP_TICK_COLOR_BGR = (0, 200, 0)
ALLOWED_RISKS = ("gas_station", "auto_repair", "dry_cleaner", "foundry")
MATERIAL_LABEL_PREFIXES = ("br", "conc", "c.b", "cb", "fr", "ir")

# --- step 5, street widths
TYPICAL_WIDTH_DEFAULT_FT = 50
WIDTH_CONSISTENT_FRAC = 0.10
LABEL_OUTWARD_FT = 70
LABEL_ALONG_PX = 200

# --- step 1, blocks
TRAPEZOID_DEVIATION_DEG = 5

# --- approved deviation 16 (assets/ stays as delivered, so these live here, per city id)
# Franklin Ave is 128 ft wide on the sheets (the width labeled) and divided by a median. street_widths_ft in
# city.json says 60 ft; this replaces it, and the block's own street_width_overrides_ft still wins over both.
STREET_WIDTHS_FT = {"new-orleans": {"Franklin Ave": 128}}
# Avenues with a median, added to median_avenues of city.json: the far curb line seen on the crop is the median.
MEDIAN_AVENUES = {"new-orleans": ["Franklin Ave"]}
# A crossing of osm.json that is one node while the two street lines meet at 2 or more nodes is computed as the mean
# of every node where the lines meet (BRIEF.md section 3, `crossings`: "the mean of the nodes where the two streets meet").

# --- approved deviation 15: tracing without corners (Williams)
STREET_LENGTH_TOLERANCE = 0.10      # a chosen block length must be within 10% of the length expected from the crossings

# --- step 7, assembly
OUTLINE_MAX_BLOCK_FRAC = 0.25
OUTLINE_MIN_SOLIDITY = 0.5
OUTLINE_SOLIDITY_MIN_AREA_M2 = 10
LABEL_NEAR_PX = 12
LABEL_NEAR_MIN_AREA_M2 = 15
HISTORY_OVERLAP_FRAC = 0.15
HISTORY_NEARBY_M = 12
TODAY_MIN_COVER = 0.30
FLOOR_HEIGHT_FT = 12
NEIGHBOR_MARGIN_M = 2
OSM_PART_MIN_INSIDE = 0.50
IOU_LEVELS = (0.5, 0.7)

# --- step 7, evidence crops
EVIDENCE_MARGIN_PX = 90
EVIDENCE_POINT_BOX_PX = 80
EVIDENCE_INK_PX = 6
EVIDENCE_ACID_PX = 3
EVIDENCE_MAX_PX = 520
EVIDENCE_QUALITY = 88
INK_BGR = (0x1A, 0x17, 0x13)       # #13171a
ACID_BGR = (0x2F, 0xE6, 0xC8)      # #c8e62f

# --- step 8, images
WEB_LONG_SIDE_PX = 1400
WEB_QUALITY = 74
# The 3D viewer's version of each crop: sharp enough to read the labels up close, small enough to publish.
VIEWER_LONG_SIDE_PX = 1600
VIEWER_QUALITY = 72
LINES_STROKE_BGR = (0xD3, 0xE1, 0xE8)   # #e8e1d3
LINES_ALPHA_GAIN = 1.3

# --- step 10, verification sample
SAMPLE_SEED = 20261203
SAMPLE_RANDOM_COUNT = 20
SAMPLE_MARGIN_PX = 70
SAMPLE_INK_PX = 5
SAMPLE_ACID_PX = 2
SAMPLE_MAX_PX = 460
SAMPLE_QUALITY = 90

# --- step 11, check
CHECK_MAX_BUILDING_FRAC = 0.25
CHECK_MIN_SOLIDITY = 0.5
CHECK_MIN_SOLIDITY_AREA_M2 = 10
