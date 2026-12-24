package com.vyshnavpc.jobboard.core.designsystem

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.path
import androidx.compose.ui.unit.dp

object AppIcons {
    private fun strokeIcon(name: String, block: ImageVector.Builder.() -> Unit): ImageVector =
        ImageVector.Builder(
            name = name,
            defaultWidth = 24.dp,
            defaultHeight = 24.dp,
            viewportWidth = 24f,
            viewportHeight = 24f
        ).apply(block).build()

    private fun ImageVector.Builder.strokePath(d: String, width: Float = 1.9f) {
        path(
            stroke = SolidColor(Color.Black),
            strokeLineWidth = width,
            strokeLineCap = StrokeCap.Round,
            strokeLineJoin = StrokeJoin.Round
        ) {
            parseSimplePath(d)
        }
    }

    private fun androidx.compose.ui.graphics.vector.PathBuilder.parseSimplePath(d: String) {
        val tokens = Regex("[MLHVZmlhvz]|-?\\d+(?:\\.\\d+)?").findAll(d).map { it.value }.toList()
        var i = 0
        var cmd = ' '
        while (i < tokens.size) {
            val token = tokens[i]
            if (token.length == 1 && token[0].isLetter()) {
                cmd = token[0]
                i += 1
            }
            when (cmd) {
                'M' -> {
                    moveTo(tokens[i].toFloat(), tokens[i + 1].toFloat())
                    i += 2
                    cmd = 'L'
                }
                'L' -> {
                    lineTo(tokens[i].toFloat(), tokens[i + 1].toFloat())
                    i += 2
                }
                'H' -> {
                    horizontalLineTo(tokens[i].toFloat())
                    i += 1
                }
                'V' -> {
                    verticalLineTo(tokens[i].toFloat())
                    i += 1
                }
                'Z', 'z' -> {
                    close()
                }
                else -> i += 1
            }
        }
    }

    val Briefcase: ImageVector by lazy {
        strokeIcon("Briefcase") {
            strokePath("M4 8 H20 V19 H4 Z")
            strokePath("M9 8 V5 H15 V8")
            strokePath("M4 13 H20")
        }
    }

    val Building: ImageVector by lazy {
        strokeIcon("Building") {
            strokePath("M5 21 V5 L12 3 L19 5 V21 Z")
            strokePath("M9 9 H11 M13 9 H15 M9 13 H11 M13 13 H15 M10 21 V17 H14 V21")
        }
    }

    val Users: ImageVector by lazy {
        strokeIcon("Users") {
            strokePath("M9 11 L12 11 L13 9 L12 6 L9 6 L8 9 Z")
            strokePath("M4 20 V18 L6 15 H15 L17 18 V20")
            strokePath("M16 11 H19 V8 H16")
            strokePath("M18 15 L20 17 V20")
        }
    }

    val Code: ImageVector by lazy {
        strokeIcon("Code") {
            strokePath("M8 8 L3 12 L8 16")
            strokePath("M16 8 L21 12 L16 16")
            strokePath("M13 6 L11 18")
        }
    }

    val Grid: ImageVector by lazy {
        strokeIcon("Grid") {
            strokePath("M4 4 H10 V10 H4 Z")
            strokePath("M14 4 H20 V10 H14 Z")
            strokePath("M4 14 H10 V20 H4 Z")
            strokePath("M14 14 H20 V20 H14 Z")
        }
    }

    val Search: ImageVector by lazy {
        strokeIcon("Search") {
            strokePath("M10 4 H12 L15 7 V11 L12 14 H8 L5 11 V7 L8 4 Z")
            strokePath("M14 14 L20 20")
        }
    }

    val Plus: ImageVector by lazy {
        strokeIcon("Plus") {
            strokePath("M12 5 V19")
            strokePath("M5 12 H19")
        }
    }

    val Back: ImageVector by lazy {
        strokeIcon("Back") {
            strokePath("M15 6 L9 12 L15 18")
        }
    }

    val External: ImageVector by lazy {
        strokeIcon("External") {
            strokePath("M14 5 H19 V10")
            strokePath("M10 14 L19 5")
            strokePath("M19 14 V19 H5 V5 H10")
        }
    }

    val ChevronDown: ImageVector by lazy {
        strokeIcon("ChevronDown") {
            strokePath("M6 9 L12 15 L18 9")
        }
    }

    val Close: ImageVector by lazy {
        strokeIcon("Close") {
            strokePath("M6 6 L18 18")
            strokePath("M18 6 L6 18")
        }
    }

    val Refresh: ImageVector by lazy {
        strokeIcon("Refresh") {
            strokePath("M20 7 V12 H15")
            strokePath("M19 12 L17 7 L12 5 L7 7 L5 12 L7 17 L12 19 L17 17")
        }
    }

    val File: ImageVector by lazy {
        strokeIcon("File") {
            strokePath("M6 3 H14 L18 7 V21 H6 Z")
            strokePath("M14 3 V7 H18")
            strokePath("M9 12 H15 M9 16 H15")
        }
    }

    val Link: ImageVector by lazy {
        strokeIcon("Link") {
            strokePath("M10 14 L14 10")
            strokePath("M9 17 L7 19 L4 16 L6 14 L8 12")
            strokePath("M15 7 L17 5 L20 8 L18 10 L16 12")
        }
    }

    val News: ImageVector by lazy {
        strokeIcon("News") {
            strokePath("M4 5 H20 V19 H4 Z")
            strokePath("M8 9 H16 M8 13 H16 M8 16 H12")
        }
    }

    val Archive: ImageVector by lazy {
        strokeIcon("Archive") {
            strokePath("M3 5 H21 V9 H3 Z")
            strokePath("M5 9 V19 H19 V9")
            strokePath("M10 13 H14")
        }
    }

    val Shield: ImageVector by lazy {
        strokeIcon("Shield") {
            strokePath("M12 3 L19 6 V12 L16 17 L12 21 L8 17 L5 12 V6 Z")
            strokePath("M9 12 L11 14 L15 10")
        }
    }

    val Filter: ImageVector by lazy {
        strokeIcon("Filter") {
            strokePath("M4 6 H20")
            strokePath("M7 12 H17")
            strokePath("M10 18 H14")
        }
    }

    val Check: ImageVector by lazy {
        strokeIcon("Check") {
            strokePath("M5 12 L10 17 L19 7")
        }
    }
}
