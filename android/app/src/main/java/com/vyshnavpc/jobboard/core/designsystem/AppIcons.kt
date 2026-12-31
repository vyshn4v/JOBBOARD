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

    private fun ImageVector.Builder.strokePath(d: String, width: Float = 1.85f) {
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
        val tokens = Regex("[MLHVCQZmlhvcqz]|-?\\d+(?:\\.\\d+)?").findAll(d).map { it.value }.toList()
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
                'C' -> {
                    curveTo(
                        tokens[i].toFloat(),
                        tokens[i + 1].toFloat(),
                        tokens[i + 2].toFloat(),
                        tokens[i + 3].toFloat(),
                        tokens[i + 4].toFloat(),
                        tokens[i + 5].toFloat()
                    )
                    i += 6
                }
                'Q' -> {
                    quadTo(
                        tokens[i].toFloat(),
                        tokens[i + 1].toFloat(),
                        tokens[i + 2].toFloat(),
                        tokens[i + 3].toFloat()
                    )
                    i += 4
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
            strokePath("M5.5 7 H18.5 C19.88 7 21 8.12 21 9.5 V17.5 C21 18.88 19.88 20 18.5 20 H5.5 C4.12 20 3 18.88 3 17.5 V9.5 C3 8.12 4.12 7 5.5 7 Z")
            strokePath("M8.5 7 V5.2 C8.5 4.26 9.26 3.5 10.2 3.5 H13.8 C14.74 3.5 15.5 4.26 15.5 5.2 V7")
            strokePath("M3 12.5 H21")
        }
    }

    val Building: ImageVector by lazy {
        strokeIcon("Building") {
            strokePath("M4.5 21 V5.5 C4.5 4.4 5.4 3.5 6.5 3.5 H17.5 C18.6 3.5 19.5 4.4 19.5 5.5 V21")
            strokePath("M2.5 21 H21.5")
            strokePath("M9 8 H11 M13 8 H15 M9 12 H11 M13 12 H15 M10 21 V16.5 H14 V21")
        }
    }

    val Users: ImageVector by lazy {
        strokeIcon("Users") {
            strokePath("M12.7 8.5 C12.7 10.27 11.27 11.7 9.5 11.7 C7.73 11.7 6.3 10.27 6.3 8.5 C6.3 6.73 7.73 5.3 9.5 5.3 C11.27 5.3 12.7 6.73 12.7 8.5 Z")
            strokePath("M3.5 19.5 C3.5 16.6 6.19 14.3 9.5 14.3 C12.81 14.3 15.5 16.6 15.5 19.5")
            strokePath("M16.2 6.2 C17.64 6.56 18.6 7.5 18.6 8.75 C18.6 10 17.64 10.94 16.2 11.3")
            strokePath("M18 14.8 C19.6 15.5 20.7 17.1 20.7 19")
        }
    }

    val Code: ImageVector by lazy {
        strokeIcon("Code") {
            strokePath("M8.5 8 L3.5 12 L8.5 16")
            strokePath("M15.5 8 L20.5 12 L15.5 16")
            strokePath("M13.5 5.5 L10.5 18.5")
        }
    }

    val Grid: ImageVector by lazy {
        strokeIcon("Grid") {
            strokePath("M5.5 4 H8.5 C9.33 4 10 4.67 10 5.5 V8.5 C10 9.33 9.33 10 8.5 10 H5.5 C4.67 10 4 9.33 4 8.5 V5.5 C4 4.67 4.67 4 5.5 4 Z")
            strokePath("M15.5 4 H18.5 C19.33 4 20 4.67 20 5.5 V8.5 C20 9.33 19.33 10 18.5 10 H15.5 C14.67 10 14 9.33 14 8.5 V5.5 C14 4.67 14.67 4 15.5 4 Z")
            strokePath("M5.5 14 H8.5 C9.33 14 10 14.67 10 15.5 V18.5 C10 19.33 9.33 20 8.5 20 H5.5 C4.67 20 4 19.33 4 18.5 V15.5 C4 14.67 4.67 14 5.5 14 Z")
            strokePath("M15.5 14 H18.5 C19.33 14 20 14.67 20 15.5 V18.5 C20 19.33 19.33 20 18.5 20 H15.5 C14.67 20 14 19.33 14 18.5 V15.5 C14 14.67 14.67 14 15.5 14 Z")
        }
    }

    val Search: ImageVector by lazy {
        strokeIcon("Search") {
            strokePath("M17.5 10.75 C17.5 14.48 14.48 17.5 10.75 17.5 C7.02 17.5 4 14.48 4 10.75 C4 7.02 7.02 4 10.75 4 C14.48 4 17.5 7.02 17.5 10.75 Z")
            strokePath("M15.7 15.7 L20 20")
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
            strokePath("M14 4.5 H19.5 V10")
            strokePath("M10.5 13.5 L19.5 4.5")
            strokePath("M19 13.5 V17.5 C19 18.6 18.1 19.5 17 19.5 H6.5 C5.4 19.5 4.5 18.6 4.5 17.5 V7 C4.5 5.9 5.4 5 6.5 5 H10.5")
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
            strokePath("M20 4.5 V9.5 H15")
            strokePath("M19.2 13.5 C18.5 17 15.5 19.5 12 19.5 C7.86 19.5 4.5 16.14 4.5 12 C4.5 7.86 7.86 4.5 12 4.5 C14.9 4.5 17.4 6.1 18.7 8.5 L20 9.5")
        }
    }

    val File: ImageVector by lazy {
        strokeIcon("File") {
            strokePath("M14 3.5 H7 C5.78 3.5 4.8 4.48 4.8 5.7 V18.3 C4.8 19.52 5.78 20.5 7 20.5 H17 C18.22 20.5 19.2 19.52 19.2 18.3 V8.7 Z")
            strokePath("M14 3.5 V8.7 H19.2")
            strokePath("M8.5 13 H15.5 M8.5 16.5 H13.5")
        }
    }

    val Link: ImageVector by lazy {
        strokeIcon("Link") {
            strokePath("M10.2 13.8 C11.86 15.46 14.54 15.46 16.2 13.8 L18.4 11.6 C20.06 9.94 20.06 7.26 18.4 5.6 C16.74 3.94 14.06 3.94 12.4 5.6 L11.2 6.8")
            strokePath("M13.8 10.2 C12.14 8.54 9.46 8.54 7.8 10.2 L5.6 12.4 C3.94 14.06 3.94 16.74 5.6 18.4 C7.26 20.06 9.94 20.06 11.6 18.4 L12.8 17.2")
        }
    }

    val News: ImageVector by lazy {
        strokeIcon("News") {
            strokePath("M5.7 4.5 H18.3 C19.52 4.5 20.5 5.48 20.5 6.7 V17.3 C20.5 18.52 19.52 19.5 18.3 19.5 H5.7 C4.48 19.5 3.5 18.52 3.5 17.3 V6.7 C3.5 5.48 4.48 4.5 5.7 4.5 Z")
            strokePath("M7.5 9 H16.5 M7.5 12.8 H16.5 M7.5 16.5 H12.7")
        }
    }

    val Archive: ImageVector by lazy {
        strokeIcon("Archive") {
            strokePath("M4.2 4.5 H19.8 C20.46 4.5 21 5.04 21 5.7 V7.5 C21 8.16 20.46 8.7 19.8 8.7 H4.2 C3.54 8.7 3 8.16 3 7.5 V5.7 C3 5.04 3.54 4.5 4.2 4.5 Z")
            strokePath("M5 8.7 V17.8 C5 19.02 5.98 20 7.2 20 H16.8 C18.02 20 19 19.02 19 17.8 V8.7")
            strokePath("M9.8 13 H14.2")
        }
    }

    val Shield: ImageVector by lazy {
        strokeIcon("Shield") {
            strokePath("M12 3 L19 6 V11.5 C19 16.05 16.02 19.85 12 21 C7.98 19.85 5 16.05 5 11.5 V6 Z")
            strokePath("M9 12.2 L11.1 14.3 L15.2 9.8")
        }
    }

    val Filter: ImageVector by lazy {
        strokeIcon("Filter") {
            strokePath("M4 6.5 H20")
            strokePath("M7 12 H17")
            strokePath("M10 17.5 H14")
        }
    }

    val Check: ImageVector by lazy {
        strokeIcon("Check") {
            strokePath("M5 12.5 L9.8 17.3 L19 7.2")
        }
    }

    val Warning: ImageVector by lazy {
        strokeIcon("Warning") {
            strokePath("M10.3 3.9 L1.8 18 C1.4 18.8 2 20 3.5 20 H20.5 C22 20 22.6 18.8 22.2 18 L13.7 3.9 C13 2.7 11 2.7 10.3 3.9 Z")
            strokePath("M12 9 V13")
            strokePath("M12 17 H12.01")
        }
    }
}
